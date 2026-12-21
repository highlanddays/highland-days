export const TIERS = ['low', 'balanced', 'high'] as const;
export type Tier = (typeof TIERS)[number];
export const CURVES = ['strong', 'soft', 'off'] as const;
export type Curve = (typeof CURVES)[number];
export const FPS_CAPS = ['auto', 30, 60] as const;
export type FpsCap = (typeof FPS_CAPS)[number];
export const CAMERA_MODES = ['follow', 'fixed'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];

export interface FxProfile {
  ssao: 'off' | 'half' | 'full';
  multisampling: number;
  water: 'sky' | 'refract' | 'mirror';
}

export interface TierProfile {
  maxDpr: number;
  shadowMap: number;
  shadowRadius: number;
  fx: FxProfile;
  grass: number;
  grassFar: number;
  texture: number;
  terrainRock: number;
  lamps: number;
  reach: number;
  decor: number;
  farStride: number;
}

export interface ReliefStep {
  ssao?: FxProfile['ssao'];
  scale?: number;
  shadow?: number;
  far?: number;
}

export interface ReliefRules {
  window: number;
  low: number;
  high: number;
  stable: number;
  backoff: number;
  maxStable: number;
  bounce: number;
  reference: number;
  steps: readonly ReliefStep[];
}

export const GRAPHICS = {
  tiers: {
    low: {
      maxDpr: 1,
      shadowMap: 0,
      shadowRadius: 2,
      fx: { ssao: 'off', multisampling: 2, water: 'sky' },
      grass: 0.4,
      grassFar: 1,
      texture: 512,
      terrainRock: 1,
      lamps: 2,
      reach: 16,
      decor: 12,
      farStride: 2,
    },
    balanced: {
      maxDpr: 1.5,
      shadowMap: 1024,
      shadowRadius: 4,
      fx: { ssao: 'half', multisampling: 4, water: 'refract' },
      grass: 0.7,
      grassFar: 1,
      texture: 1024,
      terrainRock: 3,
      lamps: 4,
      reach: 24,
      decor: 28,
      farStride: 1,
    },
    high: {
      maxDpr: 2,
      shadowMap: 2048,
      shadowRadius: 5,
      fx: { ssao: 'full', multisampling: 4, water: 'mirror' },
      grass: 1,
      grassFar: 1,
      texture: 2048,
      terrainRock: 3,
      lamps: 6,
      reach: 64,
      decor: 48,
      farStride: 1,
    },
  } satisfies Record<Tier, TierProfile>,
  maxAspect: 640 / 240,
  storageKey: 'bb.graphics',
  storageVersion: 2,
  pacing: { touchFps: 60, desktopFps: 0, window: 30, framesInFlight: 3 },
  relief: {
    window: 2,
    low: 0.8,
    high: 0.95,
    stable: 8,
    backoff: 2,
    maxStable: 64,
    bounce: 12,
    reference: 60,
    steps: [{ ssao: 'off' }, { scale: 0.9 }, { scale: 0.8 }, { shadow: 0.5 }, { far: 0.6 }, { scale: 0.7 }],
  } satisfies ReliefRules,
  auto: { lowMemoryGb: 3, lowCores: 4 },
  curve: { default: 'off', bend: { strong: 0.016, soft: 0.007, off: 0 }, side: 0.25, ease: 4, step: 2 } satisfies {
    default: Curve;
    bend: Record<Curve, number>;
    side: number;
    ease: number;
    step: number;
  },
} as const;

export interface TierBudget {
  calls: number;
  triangles: number;
  textureMb: number;
  shadowMap: number;
}

export const TIER_BUDGET = {
  low: { calls: 120, triangles: 205_000, textureMb: 96, shadowMap: 512 },
  balanced: { calls: 200, triangles: 400_000, textureMb: 192, shadowMap: 1024 },
  high: { calls: 300, triangles: 800_000, textureMb: 384, shadowMap: 2048 },
} as const satisfies Record<Tier, TierBudget>;

export const RENDER_BUDGET = { calls: TIER_BUDGET.balanced.calls, triangles: TIER_BUDGET.balanced.triangles } as const;
export const SHADOW_PROXY = { cell: 32 } as const;
export const TERRAIN_PIECE = 32;
export const STATIC_CELL = { size: 32 } as const;

export const FX = {
  ssao: { radius: 1.1, falloff: 0.8, intensity: 2.2, color: '#1c1830' },
  bloom: { threshold: 0.82, smoothing: 0.25, radius: 0.7 },
} as const;

export const BENCH = {
  param: 'bench',
  storageKey: 'bb.bench',
  version: 1,
  gpu: { size: 512, iterations: 48, warm: 2, runs: 9 },
  cpu: { loop: 400_000, slots: 4096, runs: 5 },
  gpuMs: { balanced: 3, low: 8 },
  cpuMs: { balanced: 35, low: 70 },
  weakGpu: [
    'mali-g[1-5]\\d\\b',
    'mali-t',
    'adreno[^0-9]*[3-5]\\d\\d',
    'adreno[^0-9]*6(0\\d|1[0-6])',
    'powervr',
    'swiftshader',
    'llvmpipe',
    'intel\\(r\\) hd graphics [2-5]\\d{3}',
  ],
  weakFps: 30,
  paintMs: 50,
} as const;

export const SLICE = { desktopMs: 4, touchMs: 3, idleMs: 50 } as const;

export const SHARED_GEOMETRY = { boxes: 4096 } as const;

export const PERF = {
  frames: 300,
  jankMs: 50,
  jankFrames: 3,
  panelHz: 2,
  param: 'fps',
  percentile: 0.95,
  tail: 0.99,
  chunkMs: 8,
  gpuShare: 0.5,
} as const;

export const PERF_REPORT = {
  table: 'perf_reports',
  minSeconds: 30,
  everyMs: 10 * 60_000,
  maxBinMs: 1000,
  text: { build: 40, area: 40, gpu: 120, screen: 24 },
} as const;
