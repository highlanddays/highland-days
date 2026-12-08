import { N8AOPostPass } from 'n8ao';
import {
  BloomEffect,
  CopyMaterial,
  EffectComposer,
  EffectPass,
  Pass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import {
  Color,
  HalfFloatType,
  PerspectiveCamera,
  type Texture,
  ShaderMaterial,
  Vector2,
  type Material,
  type Camera,
  type Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { FX, type FxProfile } from '../config/graphics';
import type { Grade } from '../world/environment';
import { WATER } from '../config/world';
import { GradeEffect } from './grade';
import { setWaterView, type WaterViewMode } from './water';

export interface RenderStats {
  calls: number;
  triangles: number;
}

class CountingRenderPass extends RenderPass {
  readonly stats: RenderStats = { calls: 0, triangles: 0 };

  override render(
    renderer: WebGLRenderer,
    inputBuffer: WebGLRenderTarget | null,
    outputBuffer: WebGLRenderTarget | null,
    deltaTime?: number,
    stencilTest?: boolean,
  ): void {
    super.render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest);
    this.stats.calls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;
  }
}

class WaterPass extends Pass {
  calls = 0;
  private depth: Texture | null = null;
  private readonly copy = new CopyMaterial();
  private readonly world: Scene;
  private readonly view: Camera;
  private readonly mode: WaterViewMode;

  constructor(world: Scene, view: Camera, mode: WaterViewMode) {
    super('WaterPass');
    this.world = world;
    this.view = view;
    this.mode = mode;
    this.fullscreenMaterial = this.copy;
    this.needsDepthTexture = true;
    this.needsSwap = true;
  }

  override setDepthTexture(depthTexture: Texture): void {
    this.depth = depthTexture;
  }

  override render(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget | null, outputBuffer: WebGLRenderTarget | null): void {
    if (!inputBuffer) return;
    this.copy.inputBuffer = inputBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
    const perspective = this.view instanceof PerspectiveCamera ? this.view : null;
    setWaterView({
      mode: this.mode,
      scene: inputBuffer.texture,
      depth: this.depth,
      width: inputBuffer.width,
      height: inputBuffer.height,
      near: perspective?.near ?? 0.1,
      far: perspective?.far ?? 100,
      projection: this.view.projectionMatrix,
    });
    const mask = this.view.layers.mask;
    const { autoClear } = renderer;
    const shadows = renderer.shadowMap.autoUpdate;
    const background = this.world.background;
    this.view.layers.set(WATER.view.layer);
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    this.world.background = null;
    renderer.render(this.world, this.view);
    this.calls = renderer.info.render.calls;
    this.world.background = background;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.autoClear = autoClear;
    this.view.layers.mask = mask;
  }
}

const EXPLICIT_LOD = ['#undef texture2D', '#define texture2D(s, uv) textureLod(s, uv, 0.0)', ''].join('\n');

function explicitLod(owner: object, seen: WeakSet<Material>): void {
  for (const value of Object.values(owner)) {
    const material: unknown = value instanceof ShaderMaterial ? value : (value as { material?: unknown } | null)?.material;
    if (!(material instanceof ShaderMaterial) || seen.has(material)) continue;
    seen.add(material);
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = EXPLICIT_LOD + shader.fragmentShader;
    };
    material.needsUpdate = true;
  }
}

export class PostPipeline {
  readonly passes: string[] = [];
  private readonly composer: EffectComposer;
  private readonly scenePass: CountingRenderPass;
  private readonly bloom: BloomEffect;
  private readonly grade = new GradeEffect();
  private readonly ao: N8AOPostPass | null = null;
  private readonly water: WaterPass | null = null;
  private readonly camera: Camera;
  private readonly patched = new WeakSet<Material>();

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, fx: FxProfile) {
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: fx.multisampling });
    this.scenePass = new CountingRenderPass(scene, camera);
    this.add(this.scenePass, 'scene');
    this.camera = camera;
    if (fx.water !== 'sky') {
      this.water = new WaterPass(scene, camera, fx.water);
      this.add(this.water, 'water');
    }
    if (fx.ssao !== 'off') {
      const ao = new N8AOPostPass(scene, camera, 1, 1);
      ao.setQualityMode(fx.ssao === 'half' ? 'Low' : 'Medium');
      ao.configuration.halfRes = fx.ssao === 'half';
      ao.configuration.aoRadius = FX.ssao.radius;
      ao.configuration.distanceFalloff = FX.ssao.falloff;
      ao.configuration.intensity = FX.ssao.intensity;
      ao.configuration.color = new Color(FX.ssao.color);
      ao.configuration.gammaCorrection = false;
      this.ao = ao;
      this.add(ao, 'ssao');
    }
    this.bloom = new BloomEffect({
      luminanceThreshold: FX.bloom.threshold,
      luminanceSmoothing: FX.bloom.smoothing,
      mipmapBlur: true,
      radius: FX.bloom.radius,
      levels: 5,
      intensity: 0,
    });
    this.add(new EffectPass(camera, this.bloom, this.grade, new ToneMappingEffect({ mode: ToneMappingMode.AGX })), 'bloom+grade+agx');
    const size = renderer.getSize(new Vector2());
    this.composer.setSize(size.x, size.y, false);
  }

  get stats(): RenderStats {
    const { calls, triangles } = this.scenePass.stats;
    return { calls: calls + (this.water?.calls ?? 0), triangles };
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height, false);
  }

  render(dt: number, grade: Grade): void {
    this.grade.apply(grade);
    this.bloom.intensity = grade.bloom;
    if (this.ao) explicitLod(this.ao, this.patched);
    if (!this.water) {
      this.composer.render(dt);
      return;
    }
    this.camera.layers.disable(WATER.view.layer);
    this.composer.render(dt);
    this.camera.layers.enable(WATER.view.layer);
  }

  dispose(): void {
    setWaterView({ mode: 'sky', scene: null, depth: null, width: 1, height: 1, near: 0.1, far: 100, projection: null });
    this.composer.dispose();
  }

  private add(pass: Pass, name: string): void {
    this.composer.addPass(pass);
    this.passes.push(name);
  }
}
