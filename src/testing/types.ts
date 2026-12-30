import type { NpcInfo, ViewState } from '../scenes/WorldScene';
import type { Command, DispatchResult } from '../core/commands';
import type { GameEvent } from '../core/events';
import type { GameState } from '../core/state';
import type { Appearance, AvatarInfo, Direction, Mood, PlayerMotion } from '../entities';
import type { Action, MoveVector } from '../input';
import type { SceneKey } from '../scenes/keys';
import type { DownloadStats } from '../systems/download';
import type { PropModel } from '../config/world';
import type { Props } from '../world/map/logic';
import type { PerfReading } from '../debug/perf';
import type { SliceStats } from '../engine/slicer';
import type { PerfReportRow } from '../debug/report';

export interface AreaInfo {
  id: string;
  width: number;
  height: number;
  props: Record<string, number>;
  cold: string[];
}

export interface TestApi {
  ready(): Promise<void>;
  getState(): GameState;
  dispatch(command: Command): DispatchResult;
  setSeed(seed: number): void;
  emit(event: GameEvent): void;
  scene(): SceneKey | null;
  freeze(on: boolean, poseTime?: number): Promise<void>;
  settle(): Promise<void>;
  view(): { width: number; height: number; zoom: number; pixelScale: number; ratio: number };
  enterArea(id: string, spawn?: string): Promise<AreaInfo | null>;
  actions(): Action[];
  clock(): number;
  manualTime(on: boolean): void;
  advance(seconds: number): number;
  occluding(): string[];
  travel(): { travelling: boolean; trips: number; preloaded: string[] };
  stream(): { meshes: string[]; data: number; pending: number; building: number; built: number; dropped: number } | null;
  sight(): ViewState;
  showcase(): { active: boolean; area: string | null; camera: readonly [number, number, number]; player: boolean };
  travelCard(area: string | null): void;
  ground(x: number, y: number): number | null;
  props(model: string): { x: number; y: number; z: number }[];
  boats(): {
    style: string;
    x: number;
    z: number;
    y: number;
    water: number;
    roll: number;
    pitch: number;
    length: number;
    height: number;
    dynamic: boolean;
  }[];
  setSwash(on: boolean): void;
  swash(
    x: number,
    z: number,
  ): {
    field: { x0: number; z0: number; cols: number; rows: number };
    time: number;
    distance: number;
    level: number;
    rising: boolean;
    wet: number;
    film: number;
    foam: number;
    surf: { height: number; foam: number; crest: number; slope: number } | null;
  } | null;
  stalls(): {
    x: number;
    y: number;
    z: number;
    angle: number;
    goods: { boxes: number; fish: number; gear: number; buoys: number };
    sign: { x: number; y: number; z: number } | null;
    buoy: { x: number; y: number; z: number } | null;
    boxes: { x: number; y: number; z: number }[];
  }[];
  bridgeParts(style: string): {
    length: number;
    meshes: number;
    triangles: number;
    shadowless: number;
    materials: string[];
    shadow: { meshes: number; triangles: number; shadowless: number; materials: string[] } | null;
  } | null;
  materials(): string[];
  propTriangles(model: PropModel, props?: Props): number;
  renderStats(): { calls: number; triangles: number };
  reveals(): { active: number; started: number };
  textureMemory(): number;
  glow(): { level: number; materials: number; hour: number; neon: number[] };
  lamps(): { lights: number; lit: number; heads: number; active: boolean };
  setWorldTime(nowMs: number | null): { day: number; season: string; year: number; minute: number };
  worldTimeAt(day: number, hour: number, minute?: number): number;
  frameTime(frames: number): number;
  perf(): PerfReading;
  slicer(): SliceStats;
  resetSlicer(): void;
  materialChurn(frames: number): string[];
  passAudit(): { twoPass: string[]; sharedDepth: string[] };
  renderBreakdown(): Record<string, { calls: number; triangles: number }>;
  sceneCensus(): { name: string; nodes: number; perFrame: number }[];
  frames(): number;
  pacing(): { target: number; stride: number };
  shutdown(): void;
  grass(): {
    blocks: number;
    density: number;
    time: number;
    actors: { x: number; z: number }[];
    push: boolean;
  };
  setFx(on: boolean): Promise<void>;
  graphics(): {
    tier: string;
    choice: string;
    fx: boolean;
    fps: number | 'auto';
    fpsTarget: number;
    bench: { gpu: string; gpuMs: number; cpuMs: number } | null;
    benchRuns: number;
    relief: number;
    reliefLevels: number;
  };
  setRelief(level: number): Promise<void>;
  setGraphics(change: { tier?: 'auto' | 'low' | 'balanced' | 'high'; fx?: boolean; fps?: 'auto' | 30 | 60 }): Promise<void>;
  setHour(hour: number): Promise<void>;
  audio(): {
    settings: Record<'master' | 'music' | 'sfx' | 'ambience', { on: boolean; volume: number }>;
    unlocked: boolean;
    state: string;
    format: string;
    played: Record<string, number>;
    loops: Record<string, number>;
    music: { mood: string | null; track: string | null; playing: boolean };
  };
  waterSurface(
    x?: number,
    z?: number,
  ): {
    material: string | null;
    normalMap: boolean;
    roughness: number;
    vertices: number;
    flowing: number;
    time: number;
    flow: { x: number; z: number };
    depth: number | null;
    spacing: number;
  };
  terrain(): { material: string | null; layers: number; climb: number; meshes: number; triangles: number; skirt: string | null };
  decor(): {
    flowers: { x: number; y: number; z: number; color: string; height: number; manual: boolean }[];
    blocks: number;
    drawn: number;
    flowerMaterial: string | null;
    flowerMap: string | null;
    flowerCells: number;
    flowerShadow: boolean;
    rocks: { x: number; y: number; z: number; size: number; foot: boolean; manual: boolean }[];
    rockMaterial: string | null;
    rockShadow: boolean;
    reeds: { x: number; y: number; z: number; height: number; manual: boolean }[];
    reedMaterial: string | null;
    reedsDrawn: number;
    lilies: { x: number; y: number; z: number; size: number; bloom: boolean; manual: boolean }[];
    blooms: number;
    lilyMaterial: string | null;
  };
  beds(): {
    material: string;
    triangles: number;
    bounds: { x0: number; x1: number; z0: number; z1: number; top: number } | null;
    receiveShadow: boolean;
  } | null;
  surfaces(): { ready: boolean; pbr: number };
  textures(): Promise<{
    ground: { size: number; layers: number; levels: number; compressed: boolean };
    surfaces: { ready: boolean; size: number; compressed: boolean };
    gpu: boolean;
    files: string[];
  }>;
  models(): Promise<{ files: number; meshes: number; animations: number; failed: string[] }>;
  trees(): {
    props: number;
    swaying: number;
    programs: string[];
    leaves: number;
    colored: number;
    lod: number[];
    kinds: Record<string, number>;
    carts: { total: number; bodies: number; menus: number };
    street: Record<string, number>;
    tanks: { total: number; models: number };
  };
  showGrass(on: boolean): void;
  downloads(): DownloadStats;
  lighting(): {
    hour: number;
    phase: string;
    fx: boolean;
    passes: string[];
    sunIntensity: number;
    sun: number;
    fog: number;
    exposure: number;
    shadowRadius: number;
    shadowMap: number;
    grass: number;
    sky: boolean;
    fogShown: number | null;
    fogRaw: number | null;
    env: 'sky' | 'room' | null;
    envIntensity: number;
    daylight: number;
    waterView: number;
  };
  debug(): {
    overlay: { grid: number; boxes: number; cliffs: number; deep: number; gridVisible: boolean; collisionVisible: boolean } | null;
    info: { fps: number; ms: number; calls: number; triangles: number; area: string; x: number; y: number; height: number } | null;
  };
  dialog(): { open: boolean; dialogId: string | null; line: number; done: number };
  prompt(): { key: string; text: string; x: number; y: number } | null;
  interactions(): { id: number; kind: string; action: string; area: string }[];
  setCamera(change: { yaw?: number; zoom?: number }): void;
  setHeld(kind: 'tool' | 'seed' | 'decor' | null): void;
  grid(): {
    visible: boolean;
    mode: string | null;
    target: { x: number; y: number } | null;
    valid: boolean;
    center: { x: number; y: number } | null;
  };
  camera(): {
    yaw: number;
    zoom: number;
    focus: { x: number; y: number };
    pan: { x: number; y: number };
    eye: { x: number; y: number; z: number };
  };
  bridges(): { cx: number; cy: number; angle: number; length: number; width: number; style: string }[];
  water(): {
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
  };
  drops(): { shape: string; triangles: number; opacity: number; scales: number[] };
  player(): (PlayerMotion & { area: string }) | null;
  playerYaw(): number;
  playerShown(): { x: number; y: number; alpha: number } | null;
  perfReport(): PerfReportRow | null;
  perfFeed(frames: number, gapMs: number): void;
  sendPerfReport(url: string): { row: PerfReportRow | null; sent: number };
  placePlayer(x: number, y: number, facing: Direction): void;
  playerLook(look: 'A' | 'B' | Appearance): Promise<void>;
  avatar(): AvatarInfo | null;
  playerFace(face: { mood: Mood; talking: boolean } | null): void;
  portrait(distance: number, npc?: string): void;
  npcFace(id: string, face: { mood: Mood; talking: boolean }): void;
  playerScreen(): { x: number; y: number } | null;
  npcs(): NpcInfo[];
  move(): MoveVector;
}

declare global {
  interface Window {
    __BB__?: TestApi;
  }
}
