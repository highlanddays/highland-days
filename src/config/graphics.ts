export const TIERS = ['low', 'balanced', 'high'] as const;
export type Tier = (typeof TIERS)[number];
export const CURVES = ['strong', 'soft', 'off'] as const;
export type Curve = (typeof CURVES)[number];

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
  texture: number;
}

export const GRAPHICS = {
  tiers: {
    low: { maxDpr: 1, shadowMap: 1024, shadowRadius: 2, fx: { ssao: 'off', multisampling: 2, water: 'sky' }, grass: 0.4, texture: 512 },
    balanced: {
      maxDpr: 1.5,
      shadowMap: 2048,
      shadowRadius: 4,
      fx: { ssao: 'half', multisampling: 4, water: 'refract' },
      grass: 0.7,
      texture: 1024,
    },
    high: { maxDpr: 2, shadowMap: 2048, shadowRadius: 5, fx: { ssao: 'full', multisampling: 4, water: 'mirror' }, grass: 1, texture: 2048 },
  } satisfies Record<Tier, TierProfile>,
  maxAspect: 640 / 240,
  storageKey: 'bb.graphics',
  storageVersion: 2,
  dynamic: { window: 2, lowFps: 40, highFps: 56, step: 0.1, minScale: 0.6, cooldown: 3 },
  auto: { lowMemoryGb: 3, lowCores: 4 },
  curve: { default: 'off', bend: { strong: 0.016, soft: 0.007, off: 0 }, side: 0.25, ease: 4, step: 2 } satisfies {
    default: Curve;
    bend: Record<Curve, number>;
    side: number;
    ease: number;
    step: number;
  },
} as const;

export const RENDER_BUDGET = { calls: 200, triangles: 400_000 } as const;
export const SHADOW_PROXY = { cell: 32 } as const;
export const STATIC_CELL = { size: 32, models: ['bush', 'rock', 'tea_row'] } as const;

export const FX = {
  ssao: { radius: 1.1, falloff: 0.8, intensity: 2.2, color: '#1c1830' },
  bloom: { threshold: 0.82, smoothing: 0.25, radius: 0.7 },
} as const;
