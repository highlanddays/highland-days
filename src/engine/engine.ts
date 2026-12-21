import { AgXToneMapping, Color, PCFShadowMap, WebGLRenderer, type Camera, type Scene } from 'three';
import type { InputState } from '../input/logic';
import { logger } from '../core/logger';
import { heartbeatDue } from './heartbeat';
import { FramePacer } from '../render/pacing';
import { FramesInFlight } from '../render/inflight';
import { PerfRecorder, frameGap } from '../debug/perf';
import { GRAPHICS, PERF, SLICE } from '../config/graphics';
import { FrameSlicer } from './slicer';
import type * as PostModule from '../render/post';
import type { PostPipeline, RenderStats } from '../render/post';
import { profile } from '../render/look';
import { useStableShadows } from '../render/shadows';
import type { Grade } from '../world/environment';
import type { SceneKey } from '../scenes/keys';
import { setActiveScene } from '../ui/uiState';
import type { ViewResult } from '../utils/scale';

export interface GameScene {
  readonly key: SceneKey;
  readonly world?: { scene: Scene; camera: Camera; grade?: Grade; prepare?: (renderer: WebGLRenderer, time: number) => void };
  enter(engine: Engine): void | Promise<void>;
  update?(dt: number, time: number): void;
  resize?(width: number, height: number): void;
  exit?(): void;
}

const NEUTRAL_GRADE: Grade = {
  exposure: 1,
  saturation: 1,
  contrast: 1,
  tint: new Color(1, 1, 1),
  lift: new Color(0, 0, 0),
  vignette: 0,
  bloom: 0,
};

export class Engine {
  readonly renderer: WebGLRenderer;
  readonly input: InputState;
  readonly perf = new PerfRecorder();
  readonly slicer = new FrameSlicer(
    { now: () => performance.now(), later: (run, ms) => window.setTimeout(run, ms) },
    { budgetMs: window.matchMedia('(pointer: coarse)').matches ? SLICE.touchMs : SLICE.desktopMs, idleMs: SLICE.idleMs },
  );
  view: ViewResult;
  private readonly scenes = new Map<SceneKey, GameScene>();
  private current: GameScene | null = null;
  private running = true;
  private manual = false;
  private pending = 0;
  private drawn = 0;
  private cost = 0;
  private rendered = false;
  private count = 0;
  private time = 0;
  private last = 0;
  private restarted = 0;
  private pacer = new FramePacer(
    window.matchMedia('(pointer: coarse)').matches ? GRAPHICS.pacing.touchFps : GRAPHICS.pacing.desktopFps,
    GRAPHICS.pacing.window,
  );
  private fxOn = false;
  private post: Promise<typeof PostModule> | null = null;
  private postModule: typeof PostModule | null = null;
  private readonly pipelines = new Map<Scene, PostPipeline>();
  private readonly inflight: FramesInFlight;

  constructor(parent: HTMLElement, scenes: GameScene[], view: ViewResult, input: InputState) {
    this.input = input;
    this.perf.setTarget(this.pacer.targetFps);
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.debug.checkShaderErrors = import.meta.env.MODE !== 'production';
    this.renderer.setPixelRatio(view.ratio);
    this.renderer.toneMapping = AgXToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.inflight = new FramesInFlight(this.renderer.getContext() as WebGL2RenderingContext, GRAPHICS.pacing.framesInFlight);
    useStableShadows();
    this.renderer.domElement.style.display = 'block';
    parent.append(this.renderer.domElement);
    for (const scene of scenes) this.scenes.set(scene.key, scene);
    this.view = view;
    this.resize(view);
    this.renderer.setAnimationLoop(this.tick);
  }

  setFpsTarget(fps: number): void {
    if (fps !== this.pacer.targetFps) this.pacer = new FramePacer(fps, GRAPHICS.pacing.window);
    this.perf.setTarget(this.pacer.targetFps);
  }

  get pacing(): { target: number; stride: number } {
    return { target: this.pacer.targetFps, stride: this.pacer.stride };
  }

  get frames(): number {
    return this.count;
  }

  get elapsed(): number {
    return this.time;
  }

  get scene(): SceneKey | null {
    return this.current?.key ?? null;
  }

  async start(key: SceneKey): Promise<void> {
    const next = this.scenes.get(key);
    if (!next) throw new Error(`Scene tidak dikenal: ${key}`);
    this.current?.exit?.();
    this.current = next;
    next.resize?.(this.view.width, this.view.height);
    await next.enter(this);
    if (this.current === next) setActiveScene(key);
  }

  get fx(): boolean {
    return this.fxOn;
  }

  set fx(on: boolean) {
    if (on === this.fxOn) return;
    this.fxOn = on;
    if (on) this.loadPost();
    else this.disposePipelines();
  }

  rebuildFx(): void {
    this.disposePipelines();
  }

  get stats(): RenderStats {
    const world = this.current?.world;
    const pipeline = world && this.fxOn ? this.pipelines.get(world.scene) : undefined;
    return pipeline ? pipeline.stats : { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  passes(): string[] {
    const world = this.current?.world;
    const pipeline = world && this.fxOn ? this.pipelines.get(world.scene) : undefined;
    return pipeline ? [...pipeline.passes] : [];
  }

  whenFxReady(): Promise<void> {
    return this.post ? this.post.then(() => undefined) : Promise.resolve();
  }

  resize(view: ViewResult): void {
    this.view = view;
    this.renderer.setPixelRatio(view.ratio);
    this.renderer.setSize(view.width, view.height, false);
    this.renderer.domElement.style.width = `${view.width * view.zoom}px`;
    this.renderer.domElement.style.height = `${view.height * view.zoom}px`;
    this.current?.resize?.(view.width, view.height);
    for (const pipeline of this.pipelines.values()) pipeline.setSize(view.width, view.height);
    this.render(0);
  }

  shutdown(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  sleep(): void {
    this.running = false;
  }

  wake(): void {
    if (this.running) return;
    this.running = true;
    this.restartClock();
    this.perf.restart();
  }

  restartPerf(): void {
    this.restartClock();
    this.perf.reset();
  }

  setManual(on: boolean): void {
    this.manual = on;
    this.restartClock();
    this.perf.restart();
    this.invalidate();
  }

  invalidate(frames = 1): void {
    this.pending = Math.max(this.pending, frames);
  }

  get manualTime(): boolean {
    return this.manual;
  }

  advance(seconds: number, step: number = 1 / 60): number {
    const steps = Math.max(0, Math.round(seconds / step));
    for (let i = 0; i < steps; i++) this.step(step);
    const world = this.current?.world;
    world?.scene.updateMatrixWorld();
    world?.camera.updateMatrixWorld();
    if (this.running) this.invalidate();
    else this.render(0);
    return this.time;
  }

  renderNow(): void {
    this.render(0);
  }

  get world(): { scene: Scene; camera: Camera } | null {
    return this.current?.world ?? null;
  }

  private step(dt: number): void {
    this.time += dt;
    this.onFrame(dt);
    this.current?.update?.(dt, this.time);
    this.input.endFrame();
  }

  freezeAt(time: number): void {
    this.running = false;
    this.time = time;
    this.current?.update?.(0, time);
    this.render(0);
  }

  private loadPost(): void {
    this.post ??= import('../render/post').then(
      (m) => {
        this.postModule = m;
        this.invalidate();
        return m;
      },
      (error: unknown) => {
        logger.error('Efek grafis gagal dimuat', error);
        this.fxOn = false;
        throw error;
      },
    );
    this.post.catch(() => undefined);
  }

  private disposePipelines(): void {
    for (const pipeline of this.pipelines.values()) pipeline.dispose();
    this.pipelines.clear();
  }

  private pipelineFor(world: { scene: Scene; camera: Camera }): PostPipeline | null {
    if (!this.fxOn || !this.postModule) return null;
    let pipeline = this.pipelines.get(world.scene);
    if (!pipeline) {
      pipeline = new this.postModule.PostPipeline(this.renderer, world.scene, world.camera, profile().fx);
      this.pipelines.set(world.scene, pipeline);
    }
    return pipeline;
  }

  private render(dt: number): void {
    this.count++;
    const world = this.current?.world;
    if (!world) {
      this.renderer.clear();
      return;
    }
    world.prepare?.(this.renderer, this.time);
    const pipeline = this.pipelineFor(world);
    const grade = world.grade ?? NEUTRAL_GRADE;
    const backdrop = grade.backdrop;
    if (backdrop) {
      const stage = pipeline ? 'toned' : 'raw';
      if (world.scene.fog) world.scene.fog.color.copy(backdrop.fog[stage]);
      if (world.scene.background instanceof Color) world.scene.background.copy(backdrop.background[stage]);
    }
    if (pipeline) {
      this.renderer.toneMappingExposure = 1;
      pipeline.render(dt, grade);
    } else {
      this.renderer.toneMappingExposure = grade.exposure;
      this.renderer.render(world.scene, world.camera);
    }
  }

  onFrame: (dt: number) => void = () => undefined;

  private programs(): number {
    return this.renderer.info.programs?.length ?? 0;
  }

  private textures(): number {
    return this.renderer.info.memory.textures;
  }

  private restartClock(): void {
    this.last = 0;
    this.restarted = performance.now();
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    if (this.manual) {
      if (this.rendered) {
        this.cost = now - this.drawn;
        this.rendered = false;
      }
      if (this.pending === 0 && !heartbeatDue(now, this.drawn, this.cost)) return;
      this.pending = Math.max(0, this.pending - 1);
      this.drawn = now;
      this.render(0);
      this.rendered = true;
      this.slicer.run();
      return;
    }
    if (!this.pacer.shouldRender(now) || this.inflight.busy()) return;
    const { gap, last } = frameGap(now, this.last, this.restarted);
    const dt = Math.min(0.1, gap / 1000);
    this.last = last;
    const start = performance.now();
    this.step(dt);
    const programs = this.programs();
    const textures = this.textures();
    this.render(dt);
    this.perf.mark('shader', this.programs() - programs);
    this.inflight.submitted();
    if (this.slicer.run() >= PERF.chunkMs) this.perf.mark('chunk');
    this.perf.mark('upload', this.textures() - textures);
    this.perf.push(gap, performance.now() - start);
  };
}
