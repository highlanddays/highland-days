export interface LightKey {
  hour: number;
  day: number;
  skyTop: string;
  skyHorizon: string;
  fog: string;
  sun: string;
  sunIntensity: number;
  elevation: number;
  azimuth: number;
  ambientSky: string;
  ambientGround: string;
  ambient: number;
  exposure: number;
  saturation: number;
  contrast: number;
  tint: string;
  lift: string;
  vignette: number;
  bloom: number;
}

const NIGHT: Omit<LightKey, 'hour'> = {
  day: 0,
  skyTop: '#0d1736',
  skyHorizon: '#2b3a6b',
  fog: '#26335c',
  sun: '#b8c8ff',
  sunIntensity: 1.13,
  elevation: 55,
  azimuth: 215,
  ambientSky: '#7a8ccc',
  ambientGround: '#2a3458',
  ambient: 0.71,
  exposure: 1.1,
  saturation: 0.88,
  contrast: 1.04,
  tint: '#e4eaff',
  lift: '#080d20',
  vignette: 0.15,
  bloom: 0.9,
};

const KEYS: readonly LightKey[] = [
  { hour: 0, ...NIGHT },
  {
    ...NIGHT,
    hour: 4.75,
    skyTop: '#1d2752',
    skyHorizon: '#5a5f93',
    fog: '#4b5384',
    elevation: 8,
    azimuth: 95,
    sunIntensity: 0.75,
    tint: '#dcdcf8',
  },
  {
    hour: 6.25,
    day: 0.55,
    skyTop: '#6f9fd8',
    skyHorizon: '#ffc59a',
    fog: '#f1c9a8',
    sun: '#ffb27a',
    sunIntensity: 2.03,
    elevation: 12,
    azimuth: 100,
    ambientSky: '#c8b4d8',
    ambientGround: '#5a5048',
    ambient: 0.65,
    exposure: 1,
    saturation: 1.09,
    contrast: 1.04,
    tint: '#fff8f1',
    lift: '#0d0818',
    vignette: 0.12,
    bloom: 0.75,
  },
  {
    hour: 8.5,
    day: 0.9,
    skyTop: '#5f9fe6',
    skyHorizon: '#cfe6f6',
    fog: '#d6e8f2',
    sun: '#fff0d4',
    sunIntensity: 2.5,
    elevation: 38,
    azimuth: 118,
    ambientSky: '#dfeeff',
    ambientGround: '#5f8a4c',
    ambient: 0.74,
    exposure: 0.95,
    saturation: 1.11,
    contrast: 1.05,
    tint: '#fffbf5',
    lift: '#060a12',
    vignette: 0.09,
    bloom: 0.45,
  },
  {
    hour: 12.5,
    day: 1,
    skyTop: '#4a92e8',
    skyHorizon: '#c3e2f7',
    fog: '#cfe5f2',
    sun: '#fff8e8',
    sunIntensity: 2.75,
    elevation: 62,
    azimuth: 160,
    ambientSky: '#e6f2ff',
    ambientGround: '#5f9150',
    ambient: 0.76,
    exposure: 0.86,
    saturation: 1.12,
    contrast: 1.06,
    tint: '#fffdf9',
    lift: '#050a12',
    vignette: 0.08,
    bloom: 0.4,
  },
  {
    hour: 15.75,
    day: 0.95,
    skyTop: '#5795e0',
    skyHorizon: '#f0e2c6',
    fog: '#eadcc4',
    sun: '#ffe2b0',
    sunIntensity: 2.6,
    elevation: 34,
    azimuth: 225,
    ambientSky: '#f4e6d6',
    ambientGround: '#64844a',
    ambient: 0.71,
    exposure: 0.94,
    saturation: 1.12,
    contrast: 1.06,
    tint: '#fff8ee',
    lift: '#0a0810',
    vignette: 0.1,
    bloom: 0.5,
  },
  {
    hour: 17.5,
    day: 0.7,
    skyTop: '#6a7fc8',
    skyHorizon: '#ffb46e',
    fog: '#f3b98a',
    sun: '#ffbe80',
    sunIntensity: 2.63,
    elevation: 18,
    azimuth: 252,
    ambientSky: '#f0d0c0',
    ambientGround: '#6a6048',
    ambient: 0.71,
    exposure: 1.05,
    saturation: 1.1,
    contrast: 1.04,
    tint: '#fff8ef',
    lift: '#0e0812',
    vignette: 0.13,
    bloom: 0.8,
  },
  {
    hour: 18.75,
    day: 0.3,
    skyTop: '#2f3a7a',
    skyHorizon: '#d4789a',
    fog: '#8a6a96',
    sun: '#ff8a7a',
    sunIntensity: 1.2,
    elevation: 4,
    azimuth: 262,
    ambientSky: '#8a7ab8',
    ambientGround: '#2c2638',
    ambient: 0.65,
    exposure: 1,
    saturation: 1.03,
    contrast: 1.05,
    tint: '#f8eef7',
    lift: '#0a0618',
    vignette: 0.16,
    bloom: 0.9,
  },
  { ...NIGHT, hour: 20, elevation: 30, azimuth: 235 },
];

export const LIGHTING = {
  defaultHour: 10,
  titleHour: 16.25,
  indoorHour: 11,
  sunDistance: 25,
  areaBlend: 0.55,
  keys: KEYS,
} as const;

export const SKY = {
  radius: 90,
  path: { sunrise: 5.6, sunset: 17.95, zenith: 72, depth: 60 },
  turbidity: 2,
  rayleigh: 1.5,
  mie: 0.005,
  mieG: 0.8,
  gain: 0.3,
  blend: { from: -4, to: 8 },
  clouds: { coverage: 0.32, density: 0.45, scale: 0.0002, speed: 0.00003, elevation: 0.5 },
  fog: { physical: 0.65, samples: 8 },
  env: { step: 0.25, size: 128, intensity: 0.12, hemisphere: 0.8, ground: 0.45, indoor: 0.15, roomBlur: 0.04 },
} as const;

export const NIGHT_GLOW = {
  window: { color: '#ffc677', intensity: 0.85 },
  lamp: { color: '#fff1d2', intensity: 2.6 },
  pool: { color: '#ffb35c', intensity: 0.4, radius: 3.4, size: 64, lift: 0.06 },
  step: 0.01,
} as const;

export const LAMP_LIGHT = {
  color: '#ffc58a',
  intensity: 60,
  distance: 13,
  angle: 1.1,
  penumbra: 0.85,
  decay: 2,
  drop: 0.12,
  fade: { near: 9, far: 20 },
  handoff: 3,
} as const;
