import { openStream, readBaked, type StreamedArea } from '../world/vector/load';
import { decodeChunk, gunzip, type ChunkBytes } from '../world/vector/pack';
import { farRegionSchema } from '../world/vector/schema';
import { farFile } from '../world/vector/stream';
import { ChunkBundles } from '../world/stream/bundles';
import { ChunkStreamer } from '../world/stream/streamer';
import { decodeFar } from '../world/far/logic';
import { Reveal } from '../world/far/reveal';
import { FULL_LOOK, FarView, type FarLook } from '../world/far/view';
import { chunkAt, gridOf, keyOf, parseKey, ring } from '../world/stream/logic';
import { centerOf } from '../render/bounds';
import { chunkDetail, rectGap, within } from '../world/far/detail';
import { startChunkWorker } from '../world/stream/workerClient';
import {
  Fog,
  Group,
  PerspectiveCamera,
  Scene,
  Vector3,
  type InstancedMesh,
  type Material,
  type Mesh,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { visibleCount } from '../world/nature/grass';
import { PLAYER, SIM } from '../config/balance';
import {
  CHARACTER,
  CINEMATIC,
  DEBUG,
  DEFAULT_AREA,
  FAR_VIEW,
  INTERACTION,
  STREAM,
  SLEEP,
  SWIM,
  TRAVEL,
  INTERIOR,
  SPRING,
  WATER_FX,
  WORLD_CAMERA,
  WORLD_FOG,
  WORLD_VECTOR,
  NPC,
} from '../config/world';
import { OcclusionFader } from '../world/occlusion';
import { applyGlow } from '../render/glow';
import { WaterFx } from '../world/waterFx';
import { WaterfallView } from '../world/water/mesh';
import { nearestSprings, plumesOf, springAt, springsOf, type Spring } from '../world/water/spring';
import { SteamView } from '../world/water/steam';
import { isWaterTile, waterSurface } from '../world/water/logic';
import { decodeShore, shoreFile } from '../world/water/shoreFile';
import { nearSea, shoreField, surfCues, type ShoreField } from '../world/water/swash';
import { doorById, neighbours, placeKey } from '../world/travel/logic';
import type { I18nKey } from '../content/i18n';
import { walkFactor } from '../systems/needs/logic';
import type { RestPort } from '../systems/needs/runtime';
import { dialogFor, keyLabel, nearestInteractable, type Interactable } from '../world/interact/logic';
import { DialogController } from '../systems/dialog/controller';
import { EmoteController } from '../systems/emote/controller';
import { emoteDefs } from '../systems/emote/content';
import { hitsAvatar } from '../systems/emote/logic';
import { npcDefs } from '../systems/npc/content';
import { npcBlocks, npcFaceStart, npcIdleTime, npcLook, npcPlace, npcSeed, npcVisibility } from '../systems/npc/logic';
import { avatarPalette } from '../systems/outfits/content';
import { TOUCH_CONTROLS } from '../config/controls';
import { bookOf } from '../systems/dialog/logic';
import { dialogFiles } from '../systems/dialog/content';
import { t } from '../content/i18n';
import { CHASE_IDLE, steer, stepChase, type ChaseState, type SteerLock } from '../world/camera/chase';
import {
  NEUTRAL,
  cameraOffset,
  clearReach,
  lowView,
  rotateVec,
  slopeRise,
  stepCamera,
  stepHeight,
  stepSpring,
  type CameraInput,
  type CameraRig,
  type Damped,
  type Point3,
  type Vec2,
} from '../world/camera/logic';
import { DRY, drip, seeded, splashBurst, stepWet, type WetState } from '../entities/player/wet';
import { footfalls, idleCues, strideOf } from '../entities/player/pose';
import { logger } from '../core/logger';
import { assetUrl } from '../core/assetUrl';
import type { Engine, GameScene } from '../engine/engine';
import { FixedStepper, PressLatch } from '../engine/fixedStep';
import {
  APPEARANCE,
  NpcView,
  PlayerView,
  blendMotion,
  bodyHeight,
  jumpHeight,
  stepJump,
  stepMotion,
  swimPose,
  type Appearance,
  type AvatarInfo,
  type Direction,
  type Mood,
  type PlayerMotion,
  type RegionColors,
} from '../entities';
import { uiClock } from '../ui/clock';
import { uiStore } from '../ui/uiState';
import { drain } from '../engine/slicer';
import { uploadSteps } from '../render/upload';
import { buildArea, buildChunk, chunkSteps, disposeTree, horizonMesh, preloadArea, preloadModels, setGrassDensity } from '../world/build';
import { Environment, type Grade } from '../world/environment';
import {
  beyondSea,
  bodyBlocked,
  isBlocked,
  bridgeAt,
  bridgeGuide,
  heightfieldOf,
  seaAt,
  standHeight,
  footHeight,
  bodyLevel,
  tileIndex,
  walkLevel,
  waterAt,
  type AreaData,
  type MapObject,
} from '../world/map/logic';
import { climbFactor, gradeAlong } from '../world/map/height';
import { horizonInSight } from '../world/map/terrain';
import { AUDIO } from '../config/audio';
import {
  BoxIndex,
  moodAt,
  regionWater,
  splitSea,
  type Box,
  type RegionWater,
  stepClock,
  waterBodies,
  type StepClock,
} from '../systems/audio/logic';
import type { SoundCues } from '../systems/audio/runtime';
import { SCENE } from './keys';
import { DebugOverlay } from '../debug/overlay';
import { GridOverlay, type GridState } from '../render/gridOverlay';
import type { HeldKind } from '../world/grid/logic';
import { cartShown, type CartPart } from '../world/props/logic';
import { lampHead } from '../world/props/utility';
import { NodeIndex } from '../world/nodes';
import { FpsMeter } from '../debug/logic';
import { sceneFade } from '../render/fade';
import { freezeStatic } from '../render/freeze';
import { groundTextures } from '../render/ground';
import { loadSurfaces } from '../render/surfaces';
import { setWaterSprings, setWaterTime, withWaterLayer } from '../render/water';
import { setSwashField, setSwashTime, swashTime } from '../render/swash';
import { floatAt } from '../world/props/boat';
import { loadFlowerAtlas, setGrassActors, setGrassTime } from '../render/foliage';
import { currentTier, profile } from '../render/look';
import { STATIC_CELL } from '../config/graphics';
import { LIGHTING, NIGHT_GLOW } from '../config/lighting';
import { shotAt, streamFocus, type Track, type Vec3 } from '../systems/cutscene/logic';
import { kindAt } from '../world/map/tiles';

const OCCLUSION_POINTS = [0.8, 1.5] as const;
const FIXED_LOOK: FarLook = { reach: WORLD_CAMERA.far, fine: 0, detailed: false };
const wait = (ms: number) =>
  new Promise<void>((done) => {
    uiClock.setTimeout(done, ms);
  });
export interface ViewState {
  low: boolean;
  fov: number;
  far: number;
  fog: number;
  above: number;
  shown: string[];
  fine: string[];
  inside: boolean;
}

export interface WaterState {
  inWater: boolean;
  swimming: boolean;
  body: number;
  surface: number;
  pitch: number;
  wetness: number;
  particles: number;
  ripples: number;
  splashes: number;
  waterfalls: number;
  springs: number;
  steam: number;
}
export interface NpcInfo {
  id: string;
  x: number;
  y: number;
  facing: Direction;
  visible: boolean;
  shadow: boolean;
  animating: boolean;
  blocked: boolean;
  colors: RegionColors;
  avatar: AvatarInfo | null;
}

export interface InteractionEvent {
  id: number;
  kind: Interactable['kind'];
  action: string;
  area: string;
}
const MOTION = { ...PLAYER, stride: { walk: strideOf('walk'), run: strideOf('run') }, shuffle: CHARACTER.shuffle } as const;

const SILENT: SoundCues = {
  step: () => undefined,
  water: () => undefined,
  sea: () => undefined,
  silence: () => undefined,
  music: () => undefined,
  sfx: () => undefined,
};

const AWAKE: RestPort = {
  energy: () => 100,
  sleeping: () => false,
  sleep: () => undefined,
  wake: () => undefined,
  soaking: () => false,
  soak: () => undefined,
};
const STILL: CameraInput = { rotate: 0, zoom: 0, pan: { x: 0, y: 0 }, twist: 0 };

const mapUrl = (id: string) => new URL(assetUrl(`world/${id}.json`), location.href);
const worldRaw = async (file: string): Promise<Uint8Array> => {
  const r = await fetch(new URL(assetUrl(`world/${file}`), location.href));
  if (!r.ok) throw new Error(`berkas ${file} tidak ditemukan (${String(r.status)})`);
  return new Uint8Array(await r.arrayBuffer());
};
const worldBytes = async (file: string): Promise<Uint8Array> => gunzip(await worldRaw(file));
const bundles = new ChunkBundles(worldRaw);
const worldChunk = async (id: string, cx: number, cz: number): Promise<ChunkBytes> =>
  decodeChunk(await gunzip(await bundles.chunk(id, cx, cz)));
const farDetail = async (file: string) => {
  const data = farRegionSchema.parse(JSON.parse(new TextDecoder().decode(await worldBytes(file))));
  return { far: decodeFar(data.far), landmarks: data.landmarks as MapObject[] };
};

const waterZonesOf = (stream: readonly Box[], still: readonly Box[], falls: readonly Box[], sea: readonly Box[]) => ({
  stream: new BoxIndex(stream, AUDIO.water.cell),
  sea: new BoxIndex(sea, AUDIO.water.cell),
  still: new BoxIndex(still, AUDIO.water.cell),
  falls: new BoxIndex(falls, AUDIO.water.cell),
});

function areaWaterZones(area: AreaData, falls: readonly Box[]) {
  const bodies = waterBodies(area, falls);
  const flowing = splitSea(bodies.flowing, (x, y) => seaAt(area, x, y) > 0);
  return waterZonesOf(flowing.rest, bodies.still, falls, flowing.sea);
}

function chunkWaterZones(chunks: Iterable<RegionWater>, falls: readonly Box[]) {
  const all: RegionWater = { flowing: [], still: [], sea: [] };
  for (const c of chunks) {
    all.flowing.push(...c.flowing);
    all.still.push(...c.still);
    all.sea.push(...c.sea);
  }
  return waterZonesOf(all.flowing, all.still, falls, all.sea);
}

export class WorldScene implements GameScene {
  readonly key = SCENE.world;
  readonly world: { scene: Scene; camera: PerspectiveCamera; grade: Grade; prepare: (renderer: WebGLRenderer, time: number) => void };
  readonly environment: Environment;
  area: AreaData | null = null;
  private target: { area: string; spawn?: string } = { area: DEFAULT_AREA };
  private root: Group | null = null;
  private flowers: Object3D[] = [];
  private reeds: Object3D[] = [];
  private rocks: InstancedMesh[] = [];
  private carts: { mesh: Mesh; part: CartPart; x: number; z: number }[] = [];
  private readonly maps = new Map<string, Promise<AreaData>>();
  private readonly streams = new Map<string, StreamedArea>();
  private streamer: ChunkStreamer | null = null;
  private readonly streamers = new Map<string, ChunkStreamer>();
  private readonly fars = new Map<string, FarView>();
  private farReady = false;
  private chunksDirty = false;
  private rushing = 0;
  private dataDirty = false;
  private lastFocus: { x: number; z: number } | null = null;
  private readonly chunkWorker = startChunkWorker();
  private builtSeen = 0;
  private seaWarned = false;
  private readonly preloaded = new Set<string>();
  private exitMarks: { node: Object3D; x: number; z: number }[] = [];
  private floats: Object3D[] = [];
  private engine: Engine | null = null;
  private climb = 1;
  private readonly stepper = new FixedStepper(SIM.step, SIM.maxSteps);
  private readonly latch = new PressLatch<'jump'>();
  private blend: { from: PlayerMotion; to: PlayerMotion } | null = null;
  private held: HeldKind | null = null;
  private readonly grid = new GridOverlay();
  private readonly playerView = new PlayerView();
  private npcs: NpcView[] = [];
  private npcClock = 0;
  private faceOverride: { mood: Mood; talking: boolean } | null = null;
  readonly occlusion = new OcclusionFader();
  private readonly fx = new WaterFx();
  private readonly falls = new WaterfallView();
  private readonly steam = new SteamView();
  private springs: Spring[] = [];
  private wet: WetState = DRY;
  private fxTick = 0;
  private rippleIn = 0;
  private splashes = 0;
  private trip: Promise<boolean> | null = null;
  private trips = 0;
  private manifest: Promise<Set<string>> | null = null;
  private rig: CameraRig = NEUTRAL;
  private chase: ChaseState = CHASE_IDLE;
  private lock: SteerLock | null = null;
  private trail: Vec2 | null = null;
  private far: FarView | null = null;
  private horizon: Mesh | null = null;
  private low: boolean | null = null;
  private pull = 1;
  private aimHeight: Damped | null = null;
  private cameraHeight: Damped | null = null;
  private detailAt: Vec2 | null = null;
  private detailReach = 0;
  private readonly reveal = new Reveal(FAR_VIEW.reveal.duration);
  private revealed = new Map<Object3D, string>();
  private revealAt: Vec2 | null = null;
  private nearby: Interactable | null = null;
  private debug: { overlay: DebugOverlay; meter: FpsMeter; publishIn: number } | null = null;
  readonly dialog = new DialogController(bookOf(dialogFiles()));
  readonly emotes = new EmoteController(emoteDefs());
  private done: InteractionEvent[] = [];
  private look = APPEARANCE.A;
  private lookReady: Promise<void> | null = null;
  player: PlayerMotion | null = null;
  sound: SoundCues = SILENT;
  rest: RestPort = AWAKE;
  private bed: { from: PlayerMotion; area: string } | null = null;
  private steps: StepClock = { left: 0 };
  private waterZones = waterZonesOf([], [], [], []);
  private readonly waterChunks = new Map<string, Map<string, RegionWater>>();
  private surfClock: number | null = null;
  private flight: { track: Track; hour: number; ready: boolean } | null = null;
  private queue: Promise<void> = Promise.resolve();
  private hourSource: (() => number) | null = null;
  private nowSource: (() => number) | null = null;
  private readonly shores = new WeakMap<AreaData, ShoreField | null>();
  private hourFixed: number | null = null;
  private glowing = new Set<Material>();
  private readonly nodes = new NodeIndex(lampHead());
  private glowLevel = -1;

  constructor() {
    const scene = new Scene();
    scene.matrixAutoUpdate = false;
    this.environment = new Environment(scene, WORLD_FOG, true);
    this.world = {
      scene,
      camera: withWaterLayer(new PerspectiveCamera(WORLD_CAMERA.fov, 16 / 9, WORLD_CAMERA.near, WORLD_CAMERA.far)),
      grade: this.environment.grade,
      prepare: (renderer, time) => {
        sceneFade.attach(scene);
        this.environment.prepare(renderer, time);
      },
    };
  }

  notify: (key: I18nKey) => void = () => undefined;

  setHour(hour: number): void {
    this.hourFixed = hour;
    this.environment.setHour(hour);
    this.applyGlow(true);
  }

  private shoreOf(area: AreaData): ShoreField | null {
    if (!this.shores.has(area)) this.shores.set(area, shoreField(heightfieldOf(area), nearSea(area)));
    return this.shores.get(area) ?? null;
  }

  useClock(source: () => number, now?: () => number): void {
    this.hourSource = source;
    this.nowSource = now ?? null;
  }

  followClock(): void {
    this.hourFixed = null;
    this.syncHour();
  }

  private syncHour(): void {
    const hour = this.hourFixed ?? this.hourSource?.();
    if (hour !== undefined && Math.abs(hour - this.environment.hour) > NIGHT_GLOW.step) this.environment.setHour(hour);
    this.applyGlow();
  }

  private applyGlow(force = false): void {
    const level = this.environment.nightGlow;
    if (!force && Math.abs(level - this.glowLevel) < 0.001) return;
    this.glowLevel = level;
    applyGlow(this.glowing, level);
  }

  glowState(): { level: number; materials: number } {
    return { level: this.glowLevel, materials: this.glowing.size };
  }

  get travelling(): boolean {
    return this.trip !== null;
  }

  travel(area: string, spawn: string, place = area): Promise<boolean> {
    this.trip ??= this.runTrip(area, spawn, place).finally(() => {
      this.trip = null;
    });
    return this.trip;
  }

  private async runTrip(area: string, spawn: string, place: string): Promise<boolean> {
    const known = (await this.availableAreas()).has(area);
    uiStore.set({ fade: true, prompt: null, place: known ? placeKey(place) : null });
    const shown = wait(TRAVEL.fadeMs + (known ? TRAVEL.holdMs : 0));
    await wait(TRAVEL.fadeMs);
    let ok = true;
    try {
      if (!known) throw new Error('closed');
      await Promise.all([this.fetchArea(area), shown]);
      const fresh = this.area?.id !== area;
      if (fresh) await this.load(area, spawn);
      this.spawn(spawn);
      if (fresh) await this.settle();
      this.trips++;
    } catch {
      this.notify('travel.closed');
      ok = false;
    }
    uiStore.set({ fade: false, place: null });
    return ok;
  }

  private availableAreas(): Promise<Set<string>> {
    this.manifest ??= fetch(new URL(assetUrl('maps/index.json'), location.href))
      .then((r) => r.json() as Promise<{ areas: string[] }>)
      .then((m) => new Set(m.areas));
    return this.manifest;
  }

  travelState(): { travelling: boolean; trips: number; preloaded: string[] } {
    return { travelling: this.travelling, trips: this.trips, preloaded: [...this.preloaded].sort() };
  }

  goto(area: string, spawn?: string): void {
    this.target = { area, spawn };
  }

  async showcase(area: string, path: Track, fog?: { near: number; far: number }): Promise<void> {
    const flight = { track: path, hour: this.environment.hour, ready: false };
    this.flight = flight;
    const focus = streamFocus(shotAt(path, 0), CINEMATIC.lead);
    await this.queue;
    if (this.flight !== flight) return;
    if (this.area?.id !== area) await this.load(area, undefined, { x: focus.x, y: focus.z });
    if (this.flight !== flight || !this.area) return;
    this.player = null;
    this.world.scene.remove(this.playerView.object, this.fx.object);
    uiStore.set({ prompt: null });
    this.environment.setHour(LIGHTING.titleHour);
    this.applySettings(this.area, fog);
    this.setFov(CINEMATIC.fov);
    flight.ready = true;
    this.fly(0, 0, 0);
  }

  fly(dt: number, time: number, distance: number): void {
    const { flight, area } = this;
    if (!flight?.ready || !area) return;
    const shot = shotAt(flight.track, distance);
    const focus = streamFocus(shot, CINEMATIC.lead);
    setWaterTime(time);
    setSwashTime(this.nowSource?.() ?? time * 1000);
    setGrassTime(time);
    this.updateStream(focus, dt);
    this.environment.updateLamps(focus);
    for (const f of this.flowers) setGrassDensity(f, profile().grass, focus, profile().grassFar);
    for (const r of this.reeds) setGrassDensity(r, profile().grass, focus, profile().grassFar);
    for (const r of this.rocks) r.count = visibleCount(Number(r.userData.total), profile().grass);
    this.showCarts(focus);
    this.falls.update(time, focus, profile().grass);
    this.steam.update(time, focus, profile().grass);
    this.npcClock += dt;
    this.showNpcs(dt);
    const { camera } = this.world;
    camera.position.set(...shot.at);
    camera.lookAt(...shot.look);
    this.environment.aim(focus.x, standHeight(area, focus.x, focus.z), focus.z);
  }

  showcaseState(): { active: boolean; area: string | null; camera: Vec3; player: boolean } {
    const p = this.world.camera.position;
    return {
      active: this.flight?.ready === true,
      area: this.area?.id ?? null,
      camera: [p.x, p.y, p.z],
      player: this.playerView.object.parent !== null,
    };
  }

  private endShowcase(): void {
    const flight = this.flight;
    if (!flight) return;
    this.flight = null;
    if (!flight.ready) return;
    this.environment.setHour(flight.hour);
    this.applyView(true);
  }

  private setFov(fov: number): void {
    this.world.camera.fov = fov;
    this.world.camera.updateProjectionMatrix();
  }

  async enter(engine: Engine): Promise<void> {
    this.engine = engine;
    this.endShowcase();
    try {
      await this.queue;
      if (this.area?.id !== this.target.area) await this.load(this.target.area, this.target.spawn);
      else await this.primeAt(this.target.spawn);
      await (this.lookReady ??= this.playerView.setLook(this.look));
      await this.warm(this.playerView.object);
      this.spawn(this.target.spawn);
      await this.settle();
    } catch (error) {
      logger.error(error);
      uiStore.set({ fatal: 'world.loadError' });
    }
  }

  private async settle(): Promise<void> {
    const engine = this.engine;
    if (!engine) return;
    await this.warm(this.world.scene);
    engine.slicer.flush();
    engine.renderNow();
    engine.restartPerf();
  }

  update(dt: number, time: number): void {
    this.syncHour();
    this.sound.music(moodAt(this.environment.hour));
    setWaterTime(time);
    setSwashTime(this.nowSource?.() ?? time * 1000);
    setGrassTime(time);
    const focus = this.player ? { x: this.player.x, z: this.player.y } : null;
    this.updateStream(focus, dt);
    this.environment.updateLamps(focus);
    for (const f of this.flowers) setGrassDensity(f, profile().grass, focus, profile().grassFar);
    for (const r of this.reeds) setGrassDensity(r, profile().grass, focus, profile().grassFar);
    for (const r of this.rocks) r.count = visibleCount(Number(r.userData.total), profile().grass);
    this.showCarts(focus);
    if (focus) setGrassActors([focus]);
    this.falls.update(time, focus, profile().grass);
    this.steam.update(time, focus, profile().grass);
    this.npcClock += dt;
    this.showNpcs(dt);
    for (const f of this.floats) floatAt(f, time);
    for (const m of this.exitMarks) {
      m.node.position.y = Number(m.node.userData.baseY) + Math.sin(time * INTERIOR.exit.speed) * INTERIOR.exit.bob;
      const p = this.player;
      m.node.visible = !p || Math.hypot(p.x - m.x, p.y - m.z) > INTERIOR.exit.hideNear;
    }
    const { area, player, engine } = this;
    if (!area || !player || !engine) return;
    this.updateDebug(dt, area, player, engine);
    const talking = this.dialog.open;
    this.dialog.update(dt, engine.input);
    const ready = !this.dialog.open && !this.bed && !this.travelling && player.anim === 'idle';
    if (this.emotes.update(dt, engine.input, ready, this.tappedSelf(engine))) this.sound.sfx('emote_pop');
    const acting = this.emotes.playing;
    this.playerView.emote = acting;
    const face = this.faceOverride ?? (acting ? { mood: acting.mood, talking: false } : this.dialog.face());
    this.playerView.setFace(face.mood, face.talking);
    if (this.bed) {
      if (!this.stillAsleep(engine)) this.getUp();
      this.showPlayer(dt, this.cameraInput(engine));
      return;
    }
    this.latch.note('jump', engine.input.justPressed('jump'));
    const steps = this.stepper.advance(dt);
    let current = player;
    for (let i = 0; i < steps; i++) {
      const before = current;
      current = this.simulate(area, current, engine, talking, this.stepper.step);
      this.blend = { from: before, to: current };
    }
    this.player = current;
    this.cueSound(area, player, current, dt, engine.input.isDown('run'));
    this.warnSea(area, this.intent(area, current, engine, talking));
    if (this.travelling) return;
    if (!talking && engine.input.justPressed('interact') && this.nearby?.kind === 'door') {
      const door = doorById(area, this.nearby.id);
      if (door) void this.travel(door.area, door.spawn, door.place);
    }
    if (!talking && engine.input.justPressed('interact') && this.nearby) {
      this.done = [...this.done.slice(-19), { id: this.nearby.id, kind: this.nearby.kind, action: this.nearby.action, area: area.id }];
      const id = dialogFor(this.nearby.action);
      if (id && this.dialog.has(id)) this.dialog.start(id, { player: t('player.defaultName') });
      if (this.nearby.action === 'bed') this.lieDown(area, this.nearby);
    }
    if (!talking && engine.input.justPressed('decor')) this.held = this.held === 'decor' ? null : 'decor';
    this.grid.update(area, this.player, this.held);
    this.splashAndDrip(area, this.player, dt);
    this.soak(area, this.player);
    this.showPlayer(dt, this.cameraInput(engine, dt));
  }

  private intent(area: AreaData, player: PlayerMotion, engine: Engine, talking: boolean): { x: number; y: number } {
    if (talking) return { x: 0, y: 0 };
    const tired = walkFactor(this.rest.energy());
    const move = engine.input.move();
    this.lock = this.follows() ? steer(this.lock, move, this.rig.yaw, WORLD_CAMERA.chase) : null;
    const dir = rotateVec(move, this.lock?.yaw ?? this.rig.yaw);
    return bridgeGuide(area, player.x, player.y, { x: dir.x * tired, y: dir.y * tired });
  }

  private simulate(area: AreaData, player: PlayerMotion, engine: Engine, talking: boolean, dt: number): PlayerMotion {
    const raw = this.intent(area, player, engine, talking);
    const medium = this.medium(area, player.x, player.y);
    const wade = medium === 'none' ? 1 : medium === 'deep' ? PLAYER.swimFactor : PLAYER.wadeFactor;
    const climb = bridgeAt(area, player.x, player.y)
      ? 1
      : climbFactor(gradeAlong(heightfieldOf(area), player.x, player.y, raw.x, raw.y, PLAYER.climbProbe), PLAYER.climbSlow);
    this.climb = climb;
    const lift = jumpHeight(player, PLAYER);
    const moved = stepMotion(
      player,
      { x: raw.x * wade * climb, y: raw.y * wade * climb },
      engine.input.isDown('run'),
      dt,
      area,
      MOTION,
      (x, y, fx, fy) =>
        bodyBlocked(area, x, y, walkLevel(area, fx, fy), PLAYER, lift) || npcBlocks(this.solidNpcs(), x, y, fx, fy, PLAYER.radius),
    );
    const jump = this.latch.take('jump') && !talking && medium !== 'deep';
    const jumped = stepJump(moved, jump, dt, PLAYER);
    return swimPose(player, jumped, this.medium(area, jumped.x, jumped.y) === 'deep', dt);
  }

  get bodyYaw(): number {
    return this.playerView.facingYaw;
  }

  get shown(): { x: number; y: number; alpha: number } | null {
    const s = this.shownPlayer();
    return s ? { x: s.x, y: s.y, alpha: this.stepper.alpha } : null;
  }

  private shownPlayer(): PlayerMotion | null {
    const p = this.player;
    if (!p || this.engine?.manualTime !== false || this.blend?.to !== p) return p;
    const { from } = this.blend;
    if (Math.hypot(p.x - from.x, p.y - from.y) > SIM.snap) return p;
    return blendMotion(from, p, this.stepper.alpha);
  }

  private cameraInput(engine: Engine, dt = 0): CameraInput {
    const g = engine.input.gestures();
    const key = Number(engine.input.isDown('zoomOut')) - Number(engine.input.isDown('zoomIn'));
    return {
      rotate: Number(engine.input.isDown('cameraRight')) - Number(engine.input.isDown('cameraLeft')),
      zoom: g.zoom + key * WORLD_CAMERA.keyZoom * dt,
      pan: { x: g.panX, y: g.panY },
      twist: g.twist,
    };
  }

  private lieDown(area: AreaData, bed: Interactable): void {
    const from = this.player;
    if (!from || this.bed) return;
    this.bed = { from, area: area.id };
    this.player = { x: bed.x, y: bed.y + SLEEP.along, facing: SLEEP.facing, anim: 'idle', animTime: 0 };
    this.playerView.lying = true;
    this.rest.sleep();
  }

  private getUp(): void {
    const bed = this.bed;
    this.bed = null;
    this.playerView.lying = false;
    if (bed && this.area?.id === bed.area) this.player = { ...bed.from, anim: 'idle', animTime: 0 };
    if (this.rest.sleeping()) this.rest.wake();
  }

  private stillAsleep(engine: Engine): boolean {
    const input = engine.input;
    const move = input.move();
    const stirred = move.x !== 0 || move.y !== 0 || input.justPressed('interact') || input.justPressed('jump');
    return !stirred && this.rest.sleeping() && this.area?.id === this.bed?.area;
  }

  private warnSea(area: AreaData, dir: { x: number; y: number }): void {
    const p = this.player;
    if (!p || !area.sea) return;
    const { limit, probe, rearm } = WORLD_VECTOR.coast;
    if (seaAt(area, p.x, p.y) < limit - rearm) this.seaWarned = false;
    if (this.seaWarned || (dir.x === 0 && dir.y === 0) || !beyondSea(area, p.x + dir.x * probe, p.y + dir.y * probe)) return;
    this.seaWarned = true;
    this.notify('sea.far');
  }

  enableDebug(): void {
    if (this.debug) return;
    const overlay = new DebugOverlay();
    this.debug = { overlay, meter: new FpsMeter(DEBUG.fpsWindow), publishIn: 0 };
    this.world.scene.add(overlay.root);
    if (this.area) overlay.build(this.area);
  }

  debugState(): ReturnType<DebugOverlay['state']> | null {
    return this.debug?.overlay.state() ?? null;
  }

  private updateDebug(dt: number, area: AreaData, player: PlayerMotion, engine: Engine): void {
    const d = this.debug;
    if (!d) return;
    d.meter.push(dt);
    d.overlay.update(area, player, uiStore.get().debugLayers);
    d.publishIn -= dt;
    if (d.publishIn > 0) return;
    d.publishIn = 1 / DEBUG.panelHz;
    const render = engine.stats;
    uiStore.set({
      debug: {
        ...d.meter.read(),
        calls: render.calls,
        triangles: render.triangles,
        area: area.id,
        x: Math.round(player.x * 100) / 100,
        y: Math.round(player.y * 100) / 100,
        height: Math.round(standHeight(area, player.x, player.y) * 100) / 100,
      },
    });
  }

  setCamera(change: Partial<Pick<CameraRig, 'yaw' | 'zoom'>>): void {
    this.rig = { ...this.rig, ...change };
    this.showPlayer(null);
  }

  cameraState(): CameraRig & { eye: Point3 } {
    const { x, y, z } = this.world.camera.position;
    return { ...this.rig, focus: { ...this.rig.focus }, pan: { ...this.rig.pan }, eye: { x, y, z } };
  }

  setHeld(kind: HeldKind | null): void {
    this.held = kind;
  }

  gridState(): GridState {
    return this.grid.state();
  }

  climbNow(): number {
    return this.climb;
  }

  private medium(area: AreaData, x: number, y: number): 'none' | 'shallow' | 'deep' {
    return bridgeAt(area, x, y) ? 'none' : waterAt(area, x, y, PLAYER.shallowTiles);
  }

  private bodyAt(area: AreaData, p: PlayerMotion): number {
    const ground = bodyLevel(area, p.x, p.y);
    return this.medium(area, p.x, p.y) === 'none' ? ground : bodyHeight(p.anim, ground, waterSurface(area, p.x, p.y), SWIM);
  }

  waterState(): WaterState {
    return {
      inWater: this.wet.inWater,
      swimming: this.player?.anim === 'swim' || this.player?.anim === 'tread',
      body: this.playerView.object.position.y,
      surface: this.area && this.player ? waterSurface(this.area, this.player.x, this.player.y) : 0,
      pitch: this.playerView.pitch,
      wetness: this.wet.wetness,
      splashes: this.splashes,
      waterfalls: this.falls.count(),
      springs: this.springs.length,
      steam: this.steam.count(),
      ...this.fx.counts(),
    };
  }

  dropInfo(): ReturnType<WaterFx['dropInfo']> {
    return this.fx.dropInfo();
  }

  private splashAndDrip(area: AreaData, p: PlayerMotion, dt: number): void {
    const inWater = this.medium(area, p.x, p.y) !== 'none';
    const step = stepWet(this.wet, inWater, dt, WATER_FX);
    this.wet = step.state;
    const rnd = seeded(p.x * 31.7 + p.y * 17.3 + this.fxTick++);
    if (step.splash) {
      this.splashes++;
      this.fx.add(splashBurst(p.x, waterSurface(area, p.x, p.y), p.y, WATER_FX.splashCount, rnd));
      this.fx.ripple(p.x, p.y);
    }
    this.rippleIn -= dt;
    if (inWater && p.anim !== 'idle' && this.rippleIn <= 0) {
      this.fx.ripple(p.x, p.y);
      this.rippleIn = WATER_FX.rippleEvery;
    }
    const ground = standHeight(area, p.x, p.y);
    for (let i = 0; i < step.drips; i++) this.fx.add([drip(p.x, ground, p.y, rnd)]);
    this.fx.update(dt);
    this.playerView.setWet(this.wet.wetness);
  }

  resize(width: number, height: number): void {
    this.world.camera.aspect = width / height;
    this.world.camera.updateProjectionMatrix();
  }

  private fetchArea(id: string): Promise<AreaData> {
    let p = this.maps.get(id);
    if (!p) {
      p = this.readArea(id);
      p.catch(() => this.maps.delete(id));
      this.maps.set(id, p);
    }
    return p;
  }

  private async readArea(id: string): Promise<AreaData> {
    const response = await fetch(mapUrl(id));
    if (!response.ok) throw new Error(`peta ${id} tidak ditemukan (${String(response.status)})`);
    const json: unknown = await response.json();
    const { stream } = openStream(json);
    if (stream) {
      this.streams.set(id, stream);
      this.chunkWorker?.open(id, json);
    }
    const { area, issues } = stream ? { area: stream.area, issues: [] } : readBaked(json);
    if (!area) throw new Error(`peta ${id} tidak valid: ${issues.join('; ')}`);
    if (stream) this.shores.set(area, stream.index.shore === true ? decodeShore(await worldBytes(shoreFile(id))) : null);
    const models = stream ? preloadModels(stream.index.models ?? []) : preloadArea(area);
    await Promise.all([groundTextures(), loadSurfaces(), loadFlowerAtlas(), models]);
    return area;
  }

  private async preloadNeighbours(area: AreaData): Promise<void> {
    const open = await this.availableAreas();
    await Promise.all(
      neighbours(area)
        .filter((id) => open.has(id))
        .map((id) =>
          this.fetchArea(id).then(
            () => this.preloaded.add(id),
            (error: unknown) => {
              logger.warn(error);
            },
          ),
        ),
    );
  }

  private cueSound(area: AreaData, before: PlayerMotion, after: PlayerMotion, dt: number, running: boolean): void {
    const speed = dt > 0 ? Math.hypot(after.x - before.x, after.y - before.y) / dt : 0;
    const striding = after.air === undefined && (after.anim === 'walk' || after.anim === 'run');
    const tick = stepClock(this.steps, dt, after.air || striding ? 0 : speed, running);
    this.steps = tick.clock;
    const landed = striding ? footfalls(before.gait ?? 0, after.gait ?? 0) : 0;
    const idle =
      before.anim === 'idle' && after.anim === 'idle' && !this.playerView.lying ? idleCues(before.animTime, after.animTime).length : 0;
    if (tick.step || landed > 0 || idle > 0) {
      const { x, y } = after;
      this.sound.step({
        terrain: kindAt(area.terrain, tileIndex(area, Math.floor(x), Math.floor(y))),
        bridge: bridgeAt(area, x, y) !== null,
        wading: this.medium(area, x, y) !== 'none',
      });
    }
    const z = this.waterZones;
    this.sound.water(z.stream.nearest(after.x, after.y), z.falls.nearest(after.x, after.y), z.still.nearest(after.x, after.y));
    const now = swashTime();
    const from = this.surfClock ?? now;
    this.surfClock = now;
    const sea = z.sea.nearest(after.x, after.y);
    const { crash, hiss, far, window } = AUDIO.sea;
    const cues = sea < far ? surfCues(from, now, after.x, after.y, { crash: crash.lead, hiss: hiss.lead }, window) : [];
    this.sound.sea(sea, cues);
  }

  exit(): void {
    this.sound.silence();
  }

  private load(id: string, spawnId?: string, primeAt?: { x: number; y: number }): Promise<void> {
    const run = this.queue.then(() => this.loadNow(id, spawnId, primeAt));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async loadNow(id: string, spawnId?: string, primeAt?: { x: number; y: number }): Promise<void> {
    this.farReady = false;
    const area = await this.fetchArea(id);
    const stream = this.streams.get(id);
    this.sound.silence();
    this.waterZones = this.zonesOf(area);
    this.surfClock = null;
    const ground = await groundTextures();
    this.occlusion.clear();
    this.reveal.clear();
    this.revealed = new Map();
    this.revealAt = null;
    this.fx.clear();
    this.wet = DRY;
    this.playerView.setWet(0);
    this.streamer?.root.removeFromParent();
    this.streamer = null;
    this.horizon = null;
    this.far?.root.removeFromParent();
    this.far = null;
    if (this.root) disposeTree(this.root);
    if (stream) {
      const at = primeAt ?? (spawnId ? area.spawns[spawnId] : undefined) ?? area.spawns.start ?? { x: 0, y: 0 };
      this.streamer =
        this.streamers.get(area.id) ??
        new ChunkStreamer(
          stream,
          {
            fetchChunk: async (cx, cz) => {
              const data = await worldChunk(area.id, cx, cz);
              this.chunkWorker?.chunk(area.id, data);
              return data;
            },
            build: (a, cx, cz, size) => {
              const worker = this.chunkWorker;
              const local = () => {
                this.chunksDirty = true;
                return buildChunk(a, ground, cx, cz, size);
              };
              if (!worker) return local();
              return worker.build({ id: a.id, cx, cz, size, rock: profile().terrainRock }).then(
                async (data) => {
                  const steps = chunkSteps(a, ground, cx, cz, size, data);
                  const group = this.rushing > 0 || !this.engine ? drain(steps) : await this.engine.slicer.add(steps);
                  await this.warm(group);
                  if (this.engine && this.rushing === 0) await this.engine.slicer.add(uploadSteps(this.engine.renderer, group));
                  this.chunksDirty = true;
                  return group;
                },
                (error: unknown) => {
                  logger.warn(error);
                  return local();
                },
              );
            },
            dispose: (g) => {
              this.chunksDirty = true;
              disposeTree(g);
            },
            onData: (key) => {
              const { cx, cz } = parseKey(key);
              const size = stream.index.chunk;
              const chunks = this.waterChunks.get(area.id) ?? new Map<string, RegionWater>();
              this.waterChunks.set(area.id, chunks);
              chunks.set(key, regionWater(area, { x0: cx * size, y0: cz * size, x1: (cx + 1) * size, y1: (cz + 1) * size }));
              this.dataDirty = true;
            },
            onDrop: (key) => {
              const { cx, cz } = parseKey(key);
              this.chunkWorker?.drop(area.id, cx, cz);
              this.waterChunks.get(area.id)?.delete(key);
              this.dataDirty = true;
            },
            rush: (on) => {
              this.rushing = Math.max(0, this.rushing + (on ? 1 : -1));
              if (on) this.engine?.slicer.flush();
            },
          },
          STREAM,
        );
      this.streamers.set(area.id, this.streamer);
      await this.streamer.prime(at.x, at.y);
      this.builtSeen = this.streamer.builtTotal;
      this.root = new Group();
      this.root.name = `area:${area.id}`;
      this.root.add(this.streamer.root);
      this.horizon = horizonMesh(area);
      if (this.horizon) this.root.add(this.horizon);
      if (stream.index.far) {
        this.far =
          this.fars.get(area.id) ??
          new FarView(decodeFar(stream.index.far), gridOf(area.width, area.height, stream.index.chunk), ground, STATIC_CELL.size, {
            size: stream.index.farRegion ?? FAR_VIEW.region,
            load: (rx, rz) => farDetail(farFile(area.id, rx, rz)),
          });
        this.fars.set(area.id, this.far);
        await this.far.focus(at.x, at.y, this.farLook());
        this.root.add(this.far.root);
        this.syncFar();
      }
      this.lastFocus = { x: at.x, z: at.y };
    } else this.root = buildArea(area, ground);
    freezeStatic(this.root);
    this.refreshNodes();
    this.falls.build(area);
    this.showSprings(area, stream ? this.lastFocus : null);
    this.grid.reset();
    this.world.scene.add(this.root, this.falls.object, this.steam.object, this.grid.mesh);
    this.area = area;
    setSwashField(this.shoreOf(area));
    this.debug?.overlay.build(area);
    this.applySettings(area);
    await this.placeNpcs(area);
    this.world.scene.add(this.playerView.object, this.fx.object);
    await this.warm(this.world.scene);
    if (this.engine) void this.engine.slicer.add(uploadSteps(this.engine.renderer, this.world.scene));
    this.engine?.restartPerf();
    this.farReady = true;
    this.syncFar();
    void this.preloadNeighbours(area);
  }

  private async placeNpcs(area: AreaData): Promise<void> {
    for (const npc of this.npcs) npc.dispose();
    this.npcs = [];
    this.npcClock = 0;
    const palette = avatarPalette();
    const views: NpcView[] = [];
    for (const def of npcDefs().filter((d) => d.area === area.id)) {
      const at = npcPlace(def, area);
      if (!at) {
        logger.warn(`NPC ${def.id}: titik ${def.anchor} tidak ada di area ${area.id}`);
        continue;
      }
      views.push(new NpcView({ id: def.id, look: npcLook(def, palette), ...at, faceStart: npcFaceStart(def.id) }));
    }
    const loaded = await Promise.allSettled(views.map((v) => v.load()));
    loaded.forEach((r) => {
      if (r.status === 'rejected') logger.warn(r.reason);
    });
    this.npcs = views.filter((_, i) => loaded[i]?.status === 'fulfilled');
    for (const npc of this.npcs) this.world.scene.add(npc.object);
    this.showNpcs(null);
  }

  private showNpcs(dt: number | null): void {
    const area = this.area;
    if (!area) return;
    const focus = this.player ?? { x: this.world.camera.position.x, y: this.world.camera.position.z };
    const plan = npcVisibility(
      this.npcs.map((n) => Math.hypot(n.spot.x - focus.x, n.spot.y - focus.y)),
      NPC.reach[currentTier()],
    );
    this.npcs.forEach((npc, i) => {
      const { x, y, id } = npc.spot;
      const seen = plan[i] ?? { shown: false, shadow: false, animate: false };
      npc.object.visible = seen.shown;
      if (seen.shown) npc.show(standHeight(area, x, y), npcIdleTime(this.npcClock, npcSeed(id)), dt, seen.shadow, seen.animate);
    });
  }

  private solidNpcs(): { x: number; y: number }[] {
    return this.npcs.filter((n) => n.object.visible).map((n) => n.spot);
  }

  npcInfo(): NpcInfo[] {
    const area = this.area;
    return this.npcs.map((npc) => ({
      id: npc.spot.id,
      x: npc.spot.x,
      y: npc.spot.y,
      facing: npc.spot.facing,
      visible: npc.object.visible,
      shadow: npc.shadows,
      animating: npc.object.visible && npc.animating,
      blocked: area ? isBlocked(area, npc.spot.x, npc.spot.y) : true,
      colors: npc.spot.look.colors,
      avatar: npc.avatar(),
    }));
  }

  private async warm(target: Object3D): Promise<void> {
    const renderer = this.engine?.renderer;
    if (!renderer) return;
    sceneFade.attach(target);
    try {
      if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(target, this.world.camera, this.world.scene);
      else renderer.compile(target, this.world.camera, this.world.scene);
    } catch (error) {
      logger.warn(error);
    }
  }

  private showCarts(focus: { x: number; z: number } | null): void {
    const tier = currentTier();
    for (const c of this.carts) c.mesh.visible = cartShown(c.part, tier, focus ? Math.hypot(c.x - focus.x, c.z - focus.z) : 0);
  }

  private refreshNodes(): void {
    const found = this.nodes.collect(this.root);
    this.flowers = found.flowers;
    this.reeds = found.reeds;
    this.rocks = found.rocks;
    this.carts = found.carts;
    this.exitMarks = found.exits;
    this.floats = found.floats;
    this.occlusion.setCandidates(found.props, found.owned);
    this.environment.setLampHeads(found.lamps);
    this.glowing = new Set(found.glowing);
    this.applyGlow(true);
  }

  private updateStream(focus: { x: number; z: number } | null, dt: number): void {
    const s = this.streamer;
    if (!s || !focus) return;
    if (this.horizon && this.area) this.horizon.visible = horizonInSight(this.area, focus.x, focus.z, this.world.camera.far);
    const last = this.lastFocus ?? focus;
    this.lastFocus = focus;
    const vx = dt > 0 ? (focus.x - last.x) / dt : 0;
    const vz = dt > 0 ? (focus.z - last.z) / dt : 0;
    s.update(focus.x, focus.z, vx, vz, STREAM.perFrame);
    if (!s.covered(focus.x, focus.z)) this.engine?.slicer.flush();
    const built = s.builtTotal;
    this.engine?.perf.mark('area', Math.max(0, built - this.builtSeen));
    this.builtSeen = built;
    this.applyData();
    this.flushChunks();
    if (this.reveal.update(dt).some((key) => key !== '')) this.detailAt = null;
    this.applyDetail();
  }

  private zonesOf(area: AreaData) {
    const falls = area.objects.filter((o) => o.kind === 'waterfall');
    if (!this.streams.has(area.id)) return areaWaterZones(area, falls);
    return chunkWaterZones(this.waterChunks.get(area.id)?.values() ?? [], falls);
  }

  private applyData(): void {
    const area = this.area;
    if (!this.dataDirty || !area) return;
    this.dataDirty = false;
    this.waterZones = this.zonesOf(area);
    if (this.falls.build(area)) void this.warm(this.falls.object);
    if (this.showSprings(area, this.lastFocus)) void this.warm(this.steam.object);
    this.debug?.overlay.build(area);
  }

  private showSprings(area: AreaData, at: { x: number; z: number } | null): boolean {
    this.springs = springsOf(area);
    setWaterSprings(at ? nearestSprings(this.springs, at.x, at.z, SPRING.max) : this.springs);
    return this.steam.build(plumesOf(this.springs));
  }

  private soak(area: AreaData, p: PlayerMotion): void {
    const spring = this.medium(area, p.x, p.y) === 'none' ? null : springAt(area, this.springs, p.x, p.y);
    const soaking = spring?.type === 'hot';
    if (soaking !== this.rest.soaking()) this.rest.soak(soaking);
  }

  private flushChunks(): void {
    if (this.chunksDirty && this.root) {
      this.chunksDirty = false;
      this.refreshNodes();
      this.syncFar();
    }
  }

  private syncFar(): void {
    this.detailAt = null;
    this.applyDetail();
  }

  private applyDetail(): void {
    const s = this.streamer;
    const area = this.area;
    const p = this.player;
    if (!s || !area) return;
    const at = p ? { x: p.x, y: p.y } : this.lastFocus ? { x: this.lastFocus.x, y: this.lastFocus.z } : null;
    if (!at) return;
    const { reach: props, decor } = profile();
    if (this.detailAt && props === this.detailReach && Math.hypot(at.x - this.detailAt.x, at.y - this.detailAt.y) < FAR_VIEW.detail.step)
      return;
    this.detailAt = at;
    this.detailReach = props;
    const low = this.follows();
    const size = s.chunkSize;
    const grid = gridOf(area.width, area.height, size);
    const near = new Set(ring(grid, chunkAt(grid, at.x, at.y), STREAM.radius).map(keyOf));
    const coarse = new Map<string, boolean>();
    const rules = FAR_VIEW.detail;
    const reach = (n: Object3D, max: number) => {
      const c = centerOf(n);
      return within(low, at.x, at.y, c.x, c.z, c.r, max);
    };
    const cell = STATIC_CELL.size;
    const shown = new Set<string>();
    for (const chunk of s.root.children) {
      const key = chunk.name.slice('chunk:'.length);
      const { cx, cz } = parseKey(key);
      const d = chunkDetail(low, near.has(key), rectGap(at.x, at.y, cx * size, cz * size, (cx + 1) * size, (cz + 1) * size), {
        terrain: rules.terrain,
        props,
      });
      chunk.visible = d.show;
      coarse.set(key, d.far);
      if (d.show) shown.add(key);
    }
    const cellShown = (key: string) => {
      if (!low) return true;
      const { cx, cz } = parseKey(key);
      const owner = keyOf(chunkAt(grid, (cx + 0.5) * cell, (cz + 0.5) * cell));
      return shown.has(owner) && rectGap(at.x, at.y, cx * cell, cz * cell, (cx + 1) * cell, (cz + 1) * cell) <= props;
    };
    const cellAt = (n: Object3D) => {
      const c = centerOf(n);
      return keyOf({ cx: Math.floor(c.x / cell), cz: Math.floor(c.z / cell) });
    };
    const now = new Map<Object3D, string>();
    const mark = (n: Object3D, visible: boolean, key: string) => {
      n.visible = visible;
      if (visible) now.set(n, key);
    };
    for (const chunk of s.root.children) {
      if (!chunk.visible) continue;
      const fine = coarse.get(chunk.name.slice('chunk:'.length)) !== true;
      for (const n of chunk.children)
        if (n.name === 'terrain' || n.name === 'field-beds' || n.name === 'water') n.visible = fine;
        else if (n.name === 'decor')
          for (const kind of n.children) {
            if (kind.children.length === 0) mark(kind, reach(kind, decor), '');
            else for (const block of kind.children) mark(block, reach(block, decor), '');
          }
        else if (n.name.startsWith('statics:') && n.name !== 'statics:all') {
          const key = n.name.slice('statics:'.length);
          mark(n, cellShown(key), key);
        } else if (n.name.startsWith('prop:')) {
          const key = cellAt(n);
          mark(n, cellShown(key), key);
        }
    }
    this.revealChanges(at, now);
    void this.far?.focus(at.x, at.y, this.farLook());
    this.far?.setStride(profile().farStride);
    this.far?.sync(
      true,
      (key) => coarse.get(key) ?? true,
      (key) => !cellShown(key) || this.reveal.busy(key),
      this.farLook(),
    );
  }

  private revealChanges(at: Vec2, now: Map<Object3D, string>): void {
    const from = this.revealAt;
    const smooth = from !== null && Math.hypot(at.x - from.x, at.y - from.y) <= FAR_VIEW.reveal.jump;
    this.revealAt = at;
    if (!smooth) this.reveal.stopAll();
    for (const n of this.revealed.keys()) if (!now.has(n)) this.reveal.stop(n);
    if (smooth) for (const [n, key] of now) if (!this.revealed.has(n)) this.reveal.start(n, key);
    this.revealed = now;
  }

  revealState(): { active: number; started: number } {
    return { active: this.reveal.active, started: this.reveal.started };
  }

  private applyView(force = false): void {
    const low = this.follows();
    if (!force && low === this.low) return;
    this.low = low;
    const { camera } = this.world;
    camera.fov = low ? WORLD_CAMERA.low.fov : WORLD_CAMERA.fov;
    camera.far = low ? FAR_VIEW.cameraFar : WORLD_CAMERA.far;
    camera.updateProjectionMatrix();
    this.syncFar();
    if (this.area) this.applySettings(this.area);
  }

  async settleStream(): Promise<void> {
    const s = this.streamer;
    const p = this.player;
    if (s && p) await s.prime(p.x, p.y);
    this.applyData();
    this.flushChunks();
    this.applyDetail();
    this.reveal.stopAll();
    this.detailAt = null;
    this.applyDetail();
    await this.far?.idle();
    this.detailAt = null;
    this.applyDetail();
  }

  viewState(): ViewState {
    const { camera } = this.world;
    const area = this.area;
    const ground = area ? standHeight(area, camera.position.x, camera.position.z) : 0;
    return {
      low: this.low === true,
      fov: camera.fov,
      far: camera.far,
      fog: this.world.scene.fog instanceof Fog ? this.world.scene.fog.far : 0,
      above: Math.round((camera.position.y - ground) * 100) / 100,
      shown: this.far?.shown() ?? [],
      fine: this.far?.fineRegions ?? [],
      inside: (area?.collisions ?? []).some(
        (b) => camera.position.x > b.x && camera.position.x < b.x + b.w && camera.position.z > b.y && camera.position.z < b.y + b.h,
      ),
    };
  }

  streamState(): { meshes: string[]; data: number; pending: number; building: number; built: number; dropped: number } | null {
    const s = this.streamer;
    if (!s) return null;
    const { data, pending, building, built, dropped } = s.stats();
    return { meshes: s.loadedMeshes(), data, pending, building, built, dropped };
  }

  private applySettings({ settings }: AreaData, fogOverride?: { near: number; far: number }): void {
    const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
    const indoor = settings.interior === true;
    const outdoor = this.follows() ? FAR_VIEW.fog : WORLD_FOG;
    const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
    const fog = text(settings.fog);
    uiStore.set({ indoor });
    this.environment.setAtmosphere({
      sky: text(settings.sky),
      fog,
      near: fogOverride?.near ?? num(settings.fogNear, indoor ? INTERIOR.fogNear : outdoor.near),
      far: fogOverride?.far ?? num(settings.fogFar, indoor ? INTERIOR.fogFar : outdoor.far),
      indoor: indoor ? { background: text(settings.sky) ?? INTERIOR.background, fog: fog ?? INTERIOR.background } : undefined,
    });
  }

  avatar(): AvatarInfo | null {
    return this.playerView.avatar();
  }

  private tappedSelf(engine: Engine): boolean {
    const taps = engine.input.taps();
    const head = taps.length > 0 ? this.playerView.head() : null;
    if (!head) return false;
    const rect = engine.renderer.domElement.getBoundingClientRect();
    const camera = this.world.camera;
    const screen = (v: Vector3) => {
      const p = v.clone().project(camera);
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
    };
    const feet = screen(this.playerView.object.getWorldPosition(new Vector3()));
    const top = screen(head.at.clone().add(new Vector3(0, TOUCH_CONTROLS.tap.head, 0)));
    const { aspect, pad } = TOUCH_CONTROLS.tap;
    return taps.some((tap) => hitsAvatar(tap, feet, top, aspect, pad));
  }

  playerScreen(): { x: number; y: number } | null {
    const head = this.playerView.head();
    if (!head || !this.engine) return null;
    const rect = this.engine.renderer.domElement.getBoundingClientRect();
    const mid = this.playerView.object.getWorldPosition(new Vector3()).lerp(head.at, 0.6).project(this.world.camera);
    return { x: rect.left + ((mid.x + 1) / 2) * rect.width, y: rect.top + ((1 - mid.y) / 2) * rect.height };
  }

  portrait(distance: number, npc?: string): void {
    const head = npc === undefined ? this.playerView.head() : (this.npcs.find((n) => n.spot.id === npc)?.head() ?? null);
    if (!head) return;
    const { at, forward } = head;
    this.world.camera.position.copy(at).addScaledVector(forward, distance);
    this.world.camera.lookAt(at);
    this.world.camera.updateMatrixWorld(true);
  }

  npcFace(id: string, face: { mood: Mood; talking: boolean }): void {
    const npc = this.npcs.find((n) => n.spot.id === id);
    npc?.setFace(face.mood, face.talking);
    npc?.resetFace();
    this.showNpcs(null);
  }

  forceFace(face: { mood: Mood; talking: boolean } | null): void {
    this.faceOverride = face;
    const shown = face ?? this.dialog.face();
    this.playerView.setFace(shown.mood, shown.talking);
  }

  applyProfile(): void {
    if (this.lookReady && this.playerView.stale) void this.setLook(this.look);
    for (const npc of this.npcs.filter((n) => n.stale))
      void npc.load().then(
        () => {
          this.showNpcs(null);
        },
        (error: unknown) => {
          logger.warn(error);
        },
      );
  }

  whenLookReady(): Promise<void> {
    return this.lookReady ?? Promise.resolve();
  }

  async setLook(look: Appearance): Promise<void> {
    this.look = look;
    this.lookReady = this.playerView.setLook(look);
    await this.lookReady;
    this.showPlayer(null);
  }

  resetPose(time = 0): void {
    this.npcClock = 0;
    for (const npc of this.npcs) npc.resetFace();
    this.showNpcs(null);
    if (!this.player) return;
    this.playerView.resetFace();
    this.player = { ...this.player, animTime: time, gait: time };
    this.showPlayer(null);
  }

  place(x: number, y: number, facing: Direction): void {
    if (!this.player) return;
    if (this.bed) this.getUp();
    const { heading: _heading, ...rest } = this.player;
    this.player = { ...rest, x, y, facing, anim: 'idle', animTime: 0 };
    this.showPlayer(null);
  }

  private async primeAt(spawnId?: string): Promise<void> {
    const spawns = this.area?.spawns;
    const at = spawns ? ((spawnId ? spawns[spawnId] : undefined) ?? spawns.start) : undefined;
    if (!at || !this.streamer) return;
    await this.streamer.prime(at.x, at.y);
    await this.far?.focus(at.x, at.y, this.farLook());
    this.applyData();
  }

  private spawn(spawnId?: string): void {
    if (!this.area) return;
    const spawns = this.area.spawns;
    const at = (spawnId ? spawns[spawnId] : undefined) ?? spawns.start ?? Object.values(spawns)[0] ?? { x: 0, y: 0 };
    if (this.bed || this.rest.sleeping()) this.getUp();
    this.player = { x: at.x, y: at.y, facing: 's', anim: 'idle', animTime: 0 };
    this.world.scene.add(this.playerView.object, this.fx.object);
    this.showPlayer(null);
  }

  private showPlayer(dt: number | null, input: CameraInput = STILL): void {
    const shown = this.shownPlayer();
    if (!this.area || !this.player || !shown) return;
    const area = this.area;
    const dry = !this.bed && this.medium(area, shown.x, shown.y) === 'none';
    const surface = dry ? (x: number, z: number) => footHeight(area, x, z) : null;
    this.playerView.apply(shown, this.bodyAt(area, shown), dt, jumpHeight(shown, PLAYER) + (this.bed ? SLEEP.lift : 0), surface);
    this.placeCamera(shown, dt, input);
    const h = standHeight(this.area, shown.x, shown.y);
    this.occlusion.update(
      this.world.camera,
      OCCLUSION_POINTS.map((dy) => new Vector3(shown.x, h + dy, shown.y)),
      dt,
    );
    this.updatePrompt(this.area, this.player);
  }

  interactions(): readonly InteractionEvent[] {
    return this.done;
  }

  private updatePrompt(area: AreaData, player: PlayerMotion): void {
    this.nearby = this.dialog.open ? null : nearestInteractable(area, player, INTERACTION);
    const current = uiStore.get().prompt;
    if (!this.nearby) {
      if (current) uiStore.set({ prompt: null });
      return;
    }
    const spot = new Vector3(
      this.nearby.x,
      standHeight(area, this.nearby.x, this.nearby.y) + INTERACTION.promptHeight,
      this.nearby.y,
    ).project(this.world.camera);
    const head = new Vector3(player.x, standHeight(area, player.x, player.y) + INTERACTION.headHeight, player.y).project(this.world.camera);
    const at = spot.y > head.y ? spot : head;
    const next = {
      key: keyLabel(this.engine?.input.keysFor('interact')[0]),
      text: this.bed ? ('prompt.wake' as const) : this.nearby.prompt,
      x: Math.round(((at.x + 1) / 2) * 1000) / 1000,
      y: Math.round(((1 - at.y) / 2) * 1000) / 1000,
    };
    if (current?.key !== next.key || current.text !== next.text || current.x !== next.x || current.y !== next.y)
      uiStore.set({ prompt: next });
  }

  private farLook(): FarLook {
    const look = this.follows() ? { ...FULL_LOOK, reach: profile().farReach, fine: profile().farFine } : FIXED_LOOK;
    return this.farReady ? look : { ...look, detailed: false };
  }

  private follows(): boolean {
    return uiStore.get().graphics?.camera !== 'fixed' && this.area?.settings.interior !== true;
  }

  private chaseCamera(player: PlayerMotion, dt: number | null, input: CameraInput): void {
    const from = this.trail;
    this.trail = { x: player.x, y: player.y };
    const manual = input.rotate !== 0 || input.twist !== 0;
    if (manual) this.lock = null;
    if (!dt || !from || !this.follows()) return;
    const moved = { x: (player.x - from.x) / dt, y: (player.y - from.y) / dt };
    const jump = Math.hypot(moved.x, moved.y) * dt > WORLD_CAMERA.chase.teleport;
    const next = stepChase(this.rig.yaw, this.chase, jump ? null : moved, manual, dt, WORLD_CAMERA.chase);
    this.chase = next.state;
    this.rig = { ...this.rig, yaw: next.yaw };
  }

  private pullIn(focus: Vec2, o: { x: number; z: number }, low: typeof WORLD_CAMERA.low, dt: number | null): number {
    const boxes = (this.area?.collisions ?? []).filter((b) => Math.min(b.w, b.h) >= low.solid);
    const free = clearReach(focus, { x: focus.x + o.x, y: focus.y + o.z }, boxes, low.margin);
    const want = Math.max(Math.min(1, low.near / Math.max(1e-6, Math.hypot(o.x, o.z))), free);
    this.pull = !dt || want < this.pull ? want : this.pull + (want - this.pull) * (1 - Math.exp(-low.ease * dt));
    return this.pull;
  }

  private aimAt(ground: number, dt: number | null): number {
    const { aimTime, snap } = WORLD_CAMERA.low;
    const from = this.aimHeight;
    this.aimHeight =
      !dt || !from || Math.abs(ground - from.value) > snap ? { value: ground, speed: 0 } : stepSpring(from, ground, aimTime, dt);
    return this.aimHeight.value;
  }

  private solidAt(area: AreaData, x: number, z: number): number {
    const ground = standHeight(area, x, z);
    return isWaterTile(area, Math.floor(x), Math.floor(z)) ? Math.max(ground, waterSurface(area, x, z)) : ground;
  }

  private riseOver(from: Point3, offset: Point3, low: typeof WORLD_CAMERA.low, dt: number | null): number {
    const { area } = this;
    if (!area) return 0;
    const need = slopeRise(from, offset, low.along, low.clearance, (x, z) => this.solidAt(area, x, z));
    const base = from.y + offset.y;
    const next = stepHeight(this.cameraHeight, base, need, low.riseTime, low.snap, dt);
    this.cameraHeight = next;
    return next.height - base;
  }

  private placeCamera(player: PlayerMotion, dt: number | null, input: CameraInput): void {
    if (!this.area) return;
    const { settings, width, height } = this.area;
    const indoor = settings.interior === true;
    const target = indoor ? { x: width / 2, y: height / 2 - INTERIOR.lookBack } : { x: player.x, y: player.y };
    const distance =
      typeof settings.cameraDistance === 'number' ? settings.cameraDistance : indoor ? INTERIOR.cameraDistance : WORLD_CAMERA.distance;
    this.applyView();
    const low = this.low === true ? WORLD_CAMERA.low : null;
    const zooms = indoor ? INTERIOR : (low ?? WORLD_CAMERA);
    const rules = { ...WORLD_CAMERA, minZoom: zooms.minZoom, maxZoom: zooms.maxZoom };
    const reach = low?.distance ?? distance;
    const ctx = { target, moving: player.anim !== 'idle', bounds: { width, height }, locked: indoor, distance: reach };
    this.rig = stepCamera(this.rig, input, ctx, dt, rules);
    if (!indoor) this.chaseCamera(player, dt, input);
    const { focus } = this.rig;
    const aim = lowView(low, WORLD_CAMERA, this.rig.zoom);
    const area = this.area;
    const o = cameraOffset(this.rig, reach, aim.pitch);
    const k = low ? this.pullIn(focus, o, low, dt) : 1;
    const y = this.aimAt(standHeight(area, focus.x, focus.y), dt) + aim.lift;
    const rise = low ? this.riseOver({ x: focus.x, y, z: focus.y }, { x: o.x * k, y: o.y * k, z: o.z * k }, low, dt) : 0;
    const { camera } = this.world;
    const cx = focus.x + o.x * k;
    const cz = focus.y + o.z * k;
    const floor = low ? this.solidAt(area, cx, cz) + low.safety : -Infinity;
    camera.position.set(cx, Math.max(y + o.y * k + rise, floor), cz);
    camera.lookAt(focus.x, y, focus.y);
    this.environment.aim(focus.x, y, focus.y);
  }
}
