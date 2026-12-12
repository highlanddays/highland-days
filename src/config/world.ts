export const HEIGHT_STEP = 1;
export const WATER_DEPTH = 0.55;
export const WATER = {
  surface: -0.14,
  opacity: 0.9,
  color: '#3f95c8',
  bed: '#4f86b8',
  roughness: 0.06,
  normalScale: 0.9,
  textureTiles: 3,
  flow: { speed: 0.9, steep: 0.35, cycle: 1.8, smoothing: 2, blend: 0.25 },
  still: { drift: 0.018, calm: 0.35 },
  foam: { color: '#eef5f2', amount: 0.45, cut: [0.6, 0.95], stretch: [2.2, 0.55] },
  glow: { crest: 0.22, strength: 0.18, facing: 0.08, fallback: '#bfe3ff' },
  deep: 0.35,
  look: {
    subdiv: 2,
    range: 0.5,
    exitProbe: 1.5,
    shallow: '#7fb8a8',
    deep: '#1f5a66',
    clear: 0.22,
    fresnel: { base: 0.02, strength: 1.6 },
    reflect: { min: 0.1, roughness: 0.08, strength: 2.5 },
    shore: { width: 0.07, bands: 2.2, speed: 0.9, noise: 0.45, amount: 0.45 },
    sea: { reach: 0.6, bands: 3, speed: 0.22, amount: 0.7, abyss: [1.6, 2.5], horizon: 480, fine: 160, cell: 8, coarse: 32, depth: 8 },
    sparkle: { cells: 1.3, rate: 0.1, speed: 2.2, strength: 0.6 },
  },
  view: { layer: 3, refract: 0.03, ssr: { steps: 24, step: 0.25, thickness: 0.8, strength: 2.2, edge: 0.08 } },
} as const;
export const TERRAIN_SHAPE = {
  cell: 0.5,
  relief: { large: { amp: 0.32, size: 12 }, small: { amp: 0.07, size: 2.6 }, falloff: 2 },
  flatTerrain: ['tilled', 'paving', 'asphalt', 'stone', 'wood_floor', 'ceramic', 'carpet', 'water'],
  flatMargin: 0.6,
  flatKinds: ['road', 'bridge', 'door', 'spawn', 'waterfall'],
  rockGrade: 1.2,
  rock: { subdiv: 3, amp: 0.11, size: 0.55, sharp: 4, stretch: 1 },
  shore: { band: 0.22, wet: 0.22, deep: 0.42 },
  budget: { triangles: 40000, meshes: 2 },
} as const;
export const WORLD_VECTOR = {
  chunk: 64,
  edge: { cliff: 0.5, slope: 3 },
  edgeBlend: 1.2,
  ledge: { band: 0.25, reach: 0.75, stairs: 0.5 },
  pond: { shore: 1.4, slope: 1.2, depth: 0.55 },
  rail: 0.12,
  fall: { near: 1.5 },
  river: { width: 2.4, depth: 0.5, shore: 0.6, bank: 0.7, sample: 0.25, fade: 2, flowScale: 64 },
  coast: { beach: 5, shelf: 16, depth: 2.6, limit: 10, probe: 0.8, rearm: 4, mouth: 5 },
  soft: 0.75,
  flowers: { size: 2.4, soft: 0.08, seed: 41 },
} as const;
export const WORLD_EDGE = {
  rings: [0.5, 1, 1.5, 2, 3, 4, 6, 9, 13, 18, 24, 31, 40],
  spring: 1,
  near: 2,
  blend: [0.5, 3],
  flatFalloff: 2,
  flatSpread: 0.35,
  hill: { amp: 3.2, size: 15, from: 5, to: 30 },
} as const;
export const TERRAIN_LOOK = {
  jitter: 0.02,
  sideShade: 0.8,
  hillTint: 0.2,
  slopeShade: 1.7,
  organic: ['grass', 'grass_flowers', 'dirt', 'sand', 'path'],
} as const;
export const FIELD_BED = {
  raise: 0.05,
  bevel: 0.12,
  lift: 0.008,
  sideTone: 0.8,
  topTone: 0.96,
} as const;

export const GRASS = {
  block: 16,
  lod: { near: 12, far: 28, keep: 0.3 },
  fieldMargin: 0.08,
  steep: 0.9,
  clear: { kinds: ['road', 'bridge', 'door', 'waterfall'], props: ['tree', 'pine', 'bamboo', 'banana', 'bush', 'rock'], margin: 0.15 },
  wind: { dir: [0.8, 0.6], wave: 0.45, speed: 1.7, amp: 0.1, gust: { size: 0.12, speed: 0.35, amp: 0.12 } },
  part: { radius: 0.85, core: 0.25, push: 0.38, sink: 0.4 },
  far: 1e5,
} as const;
export const TREE_LOD = { distances: [30, 60], hysteresis: 0.1 } as const;

export const TREE_WIND = {
  speed: 0.9,
  wave: 0.35,
  amp: 0.06,
  gust: 0.08,
  flutter: 0.025,
  flutterSpeed: [5.1, 6.3, 4.7],
  flutterScale: 2.3,
} as const;
export const BRUSH = { assets: ['trees/shrub'], core: 0.15, radius: 0.8, push: 0.32, sink: 0.22 } as const;
export const FLOWERS = {
  step: 0.5,
  density: 0.75,
  minWeight: 0.4,
  fieldMargin: 0.3,
  height: [0.2, 0.36],
  size: [1.1, 1.5],
  patch: { size: 3.5, seed: 83, mix: 0.25 },
  colors: { putih: '#fbf6ec', kuning: '#ffd24a', merah_muda: '#ff9cc2', ungu: '#b48cf0', jingga: '#ffad5c' },
  atlas: { file: 'textures/flowers/atlas', size: 1024, grid: 4, leaf: 5, stem: 6, pad: 0.05 },
  extra: { merah: { cell: 7, color: '#e04a5a' } },
  head: { radius: 0.09, cup: 0.03 },
  leaf: { at: [0.3, 0.55], length: 0.17, width: 0.075, rise: 0.12 },
  stemWidth: 0.014,
  alphaTest: 0.5,
} as const;
export const ROCKS = {
  step: 0.9,
  flat: 0.6,
  cliff: 1.4,
  reach: 0.9,
  foot: 0.45,
  meadow: 0.012,
  size: { foot: [0.3, 0.7], meadow: [0.14, 0.3] },
  squash: [0.5, 0.75],
  sink: 0.25,
  color: '#9c9a92',
  tint: 0.12,
  detail: 1,
  bump: 0.18,
} as const;
export const REEDS = {
  step: 0.45,
  density: 0.7,
  dry: -0.16,
  wet: 0.2,
  search: 1.5,
  band: 0.45,
  clear: 0.9,
  trodden: { layers: ['dirt', 'path', 'stone', 'wood_floor', 'asphalt', 'paving'], max: 0.08 },
  patch: { size: 2.6, seed: 97, cut: 0.52 },
  height: [0.55, 1],
  size: [0.9, 1.3],
  blades: 6,
  blade: { width: 0.075, lean: [0.1, 0.24], top: [0.72, 1], mid: 0.5 },
  plumes: 2,
  plume: { stalk: [0.88, 1], length: 0.26, width: 0.12, stem: 0.018, sink: 0.15 },
  cells: { blade: 8, plume: 9 },
  shade: [0.55, 0.8, 1],
} as const;
export const LILIES = {
  step: 0.8,
  density: 0.5,
  depth: 0.22,
  margin: 0.55,
  calm: 0.5,
  patch: { size: 3, seed: 59, cut: 0.25 },
  size: [0.26, 0.42],
  bloom: 0.3,
  lift: 0.012,
  cells: { pad: 10, bloom: 11 },
  pad: { center: 0.012, rim: 0.02, segments: 8 },
  rings: [
    { radius: 0.24, base: 0.03, rise: 0.07, turn: 0 },
    { radius: 0.15, base: 0.05, rise: 0.11, turn: 0.39 },
  ],
  segments: 8,
} as const;
export const DECOR_TYPES = ['flower', 'rock', 'reed', 'lily'] as const;
export const SHADOW = { extent: 15, bias: -0.0015, normalBias: 0.02, taps: 12 } as const;
export const WORLD_CAMERA = {
  fov: 30,
  pitchDeg: 40,
  distance: 13,
  near: 0.5,
  far: 120,
  minZoom: 0.55,
  maxZoom: 1.7,
  zoomStep: 0.12,
  keyZoom: 8,
  rotateSpeed: 2.2,
  follow: 9,
  recenter: 2.5,
  maxPan: 9,
  panPerPixel: 0.0018,
  edgeInset: 3,
  low: {
    fov: 50,
    pitchDeg: 13,
    pitchFarDeg: 34,
    distance: 6.2,
    lift: 1.25,
    minZoom: 0.75,
    maxZoom: 2.2,
    clearance: 0.6,
    margin: 0.35,
    near: 0.6,
    solid: 1.5,
    ease: 3,
  },
  chase: {
    delay: 0.35,
    response: 1.6,
    maxTurn: 2.2,
    backAngle: 2.4,
    backFactor: 0.3,
    pause: 2.5,
    minSpeed: 0.6,
    relock: 0.45,
    teleport: 2,
  },
} as const;
export const STREAM = { radius: 1, preload: 24, keep: 12, perFrame: 1, parallel: 2, drop: 10 } as const;
export const FAR_VIEW = {
  cell: 2,
  quantum: 0.05,
  skirt: 3,
  sink: 0.06,
  noWater: -128,
  fog: { near: 70, far: 300 },
  cameraFar: 460,
  detail: { terrain: 28, step: 2 },
  shapes: {
    houses: ['building', 'ruko', 'minimarket', 'farmhouse', 'kos', 'rumah_panggung', 'warung', 'warung_tenda', 'pos_ronda'],
    trees: {
      pine: { kind: 'cone', width: 0.45, leaves: '#3d7448' },
      tree: { kind: 'blob', width: 0.8, leaves: '#5c9a45' },
      bamboo: { kind: 'blob', width: 0.45, leaves: '#6f9a45' },
      banana: { kind: 'blob', width: 0.9, leaves: '#6aa84f' },
    },
    bark: '#5e4232',
    wall: '#e9dcc3',
    roof: '#8f3f32',
    eave: 0.68,
    sink: 0.1,
  },
} as const;
export const DEFAULT_AREA = 'sandbox';
export const KAWASAN = {
  lembang: { area: 'bandung', x: 140, z: 72, w: 48, h: 36, lift: 2 },
  buahbatu: { area: 'bandung', x: 206, z: 196, w: 44, h: 34, lift: 0 },
} as const;
export const TITLE_START = { area: 'bandung', spawn: 'buahbatu' } as const;
export const CINEMATIC = {
  lead: 18,
  fov: 34,
  samples: 32,
  maxAspect: 2.4,
  clearance: 7,
  minLoopSeconds: 60,
  pitch: { min: 10, max: 35 },
} as const;
export const AREA_ID_PATTERN = /^[a-z0-9_]+$/;
export const WORLD_SKIRT = 40;
export const INTERIOR = {
  background: '#14111f',
  fogNear: 60,
  fogFar: 120,
  cameraDistance: 15,
  lookBack: 0.3,
  minZoom: 0.7,
  maxZoom: 1.3,
  frontWall: 0.45,
  exit: { glow: '#ffd166', mat: '#7a4a2c', frame: '#6b4223', bob: 0.1, speed: 3.2, height: 1.1, hideNear: 1.6 },
} as const;
export const WATER_FX = {
  dryTime: 8,
  dripTime: 4,
  dripRate: 14,
  splashCount: 40,
  dropRadius: 0.045,
  dropDetail: 1,
  dropStretch: 1.15,
  dropFade: 0.7,
  dropOpacity: 0.55,
  dropGlow: 0.08,
  dropRoughness: 0.05,
  maxParticles: 160,
  gravity: 9.8,
  rippleEvery: 0.4,
  ripples: { max: 8, life: 1.8, speed: 0.85, width: 0.14, waves: 7, strength: 1.4 },
  drop: '#d8eef2',
  ripple: '#eef8ff',
  wetTint: '#6f84a8',
  wetAmount: 0.45,
  sink: 12,
} as const;
export const INTERACTION = { reach: 0.9, facingBias: 0.35, promptHeight: 1.6, headHeight: 2.1 } as const;
export const INTERACT_PROMPTS = {
  bed: 'prompt.sleep',
  shipping_bin: 'prompt.ship',
  board: 'prompt.read',
  shop: 'prompt.shop',
  enter: 'prompt.enter',
  exit: 'prompt.exit',
  use: 'prompt.use',
} as const;
export const HILL = { flat: 0.35, flatTolerance: 0.05, maxGrade: 0.9, solidMin: 1.5 } as const;
export const ROAD = {
  dash: 1.1,
  gap: 0.9,
  line: 0.12,
  edgeInset: 0.22,
  curb: { width: 0.2, height: 0.14, stripe: 0.5 },
  lift: { surface: 0.012, line: 0.022 },
  colors: { line: '#eeeae0', curb: '#c9c4b8', curbDark: '#2f2f33' },
  textureTiles: 4,
} as const;
export const WATERFALL = {
  out: 0.06,
  lip: 0.35,
  flow: 1.6,
  foamRadius: 0.9,
  puffs: 7,
  puffSize: 0.22,
  rings: 3,
  ringLife: 1.6,
  opacity: 0.88,
  colors: { curtain: '#d9f0ff', foam: '#ffffff', mist: '#eef8ff' },
} as const;
export const DOOR_STEP = {
  building: { w: 1.6, d: 0.7, h: 0.18, gap: 0.1, depth: 4 },
  porch: { d: 1.6, h: 0.2 },
  farmhouse: { w: 1.8, d: 0.9, h: 0.2, gap: 0.11, depth: 4.6 },
} as const;
export const STAIRS = { footing: 0.4, perMeter: 4, nosing: 0.04, slab: 0.07, jitter: 0.012, density: 1.6 } as const;
export const PAVING = { across: 0.2, joint: 0.005, bevel: 0.016, surfaceMeters: 1, maxStretch: 0.05 } as const;
export const SIGNS = {
  text: { px: 96, pad: 40, roughness: 0.7, font: { family: '"Nunito", sans-serif', weight: 800 } },
  place: { height: 0.36, depth: 0.07, post: 0.55, margin: 0.14, maxWidth: 1.9, stain: '#8a5a36', trim: '#5a3a22', ink: '#f6ecd2' },
  street: {
    pole: { radius: 0.045, height: 2.55, color: '#7d878c' },
    plate: { height: 0.36, depth: 0.03, maxWidth: 1.7 },
    green: '#1f6b45',
    ink: '#ffffff',
  },
  styles: ['place', 'street'],
} as const;

export const SHOP_SIGN_STYLES = ['board', 'painted', 'hanging', 'neon', 'banner'] as const;
export type ShopSignStyle = (typeof SHOP_SIGN_STYLES)[number];

export const SHOP_SIGNS = {
  height: 0.5,
  lean: 0.5,
  frame: '#3b2a20',
  ink: '#fff7e6',
  painted: { board: '#f1e3c2', tilt: 0.035, font: { family: '"Fredoka", sans-serif', weight: 700 } },
  neon: { face: '#fbfbf6', body: '#2e3236', depth: 0.16, glow: 0.55, font: { family: '"Nunito", sans-serif', weight: 800 } },
  banner: { height: 0.62, rope: '#e8e2d2', font: { family: '"Fredoka", sans-serif', weight: 700 } },
  hanging: { drop: 0.22 },
} as const;

export const BULLETIN = {
  w: 1.3,
  h: 0.85,
  post: 2.05,
  frame: 0.08,
  depth: 0.05,
  panel: '#d8b07c',
  trim: '#6b4223',
  pin: '#d9443a',
  roof: { over: 0.08, depth: 0.3, tilt: 0.3, gap: 0.24 },
  header: { height: 0.17, background: '#6b4223', ink: '#fff7e6' },
  notes: [
    { hex: '#f7f3e8', x: -0.38, y: 0.12, w: 0.36, h: 0.46, tilt: 0.04 },
    { hex: '#f6e27a', x: 0.06, y: 0.2, w: 0.3, h: 0.3, tilt: -0.06 },
    { hex: '#f7f3e8', x: 0.42, y: 0.08, w: 0.32, h: 0.42, tilt: 0.02 },
    { hex: '#f4b6c2', x: -0.1, y: -0.2, w: 0.28, h: 0.26, tilt: 0.08 },
    { hex: '#b9d8f0', x: 0.3, y: -0.24, w: 0.3, h: 0.22, tilt: -0.03 },
  ],
} as const;

export const POS_RONDA = {
  w: 2.6,
  d: 2.2,
  floor: 0.55,
  post: 2.15,
  plinth: 0.18,
  rails: [0.3, 0.6],
  roof: { over: 0.35, rise: 0.85, color: '#b5583d' },
} as const;

export const WARUNG = {
  w: 3,
  d: 2.2,
  h: 2.2,
  base: 0.15,
  counter: 0.95,
  roof: { over: 0.8, rise: 0.45 },
  sachets: ['#e04a3a', '#f2c94c', '#3f8fd0', '#e07a2e', '#4caf50', '#d64a8a', '#f2c94c', '#3f6ec4'],
  sign: { height: 0.4, background: '#2f6e4a', ink: '#fff7e6' },
} as const;

export const HOUSE = {
  ell: { wing: 0.42, inset: 1.7, minW: 5.5 },
  twin: { split: 0.56, recess: 0.6, minW: 6 },
  shed: { rise: 0.24, max: 1.1 },
  teras: { w: 2.6, d: 1.5, column: 0.2, slab: 0.12, h: 2.43 },
  balcony: { w: 2.8, d: 0.95, rail: 1, slab: 0.14 },
  carport: { w: 2.7, h: 2.5, minW: 6 },
  yard: { d: 1.8, gate: 1.5, post: 0.3, besi: 1.15, tembok: 1.05 },
  canopy: { w: 1.45, d: 0.5, slab: 0.07, lift: 0.28 },
  windows: { lebar: 1.6 },
  looks: {
    walls: ['#f4e3c6', '#f3efe2', '#dfe9d6', '#cfe2f0', '#fde6a6', '#f6d2bf', '#e4e2dc', '#e8d8f0', '#d6e6e0', '#f2d0a4'],
    roofs: ['#9b3b2f', '#7a3a2a', '#b5583d', '#5a4f48', '#3f4a52', '#4a6b8a', '#3e5a3a', '#6b4a3a'],
    trims: ['#f3ead6', '#ffffff', '#e8dcc2', '#5a4a3e', '#3b3f45'],
    doors: ['#7a4a28', '#5a3a22', '#8a5a36', '#3e5a6e', '#6b2f2a', '#2f3a3f'],
    plans: { box: 4, ell: 4, twin: 3 },
    roof: { gable: 4, hip: 4, shed: 2, flat: 1 },
    front: { '': 3, teras: 4, carport: 2, balkon: 2 },
    gate: { '': 3, besi: 3, tembok: 2 },
    window: { nako: 3, kupu: 3, lebar: 3, krepyak: 2 },
    canopy: 0.5,
    brick: 0.15,
    floors2: 0.3,
  },
} as const;

export const NATURE = ['tree', 'pine', 'bamboo', 'banana', 'bush', 'rock'] as const;
export const PANGGUNG = {
  w: 6,
  d: 4.4,
  kolong: 0.9,
  floor: 0.1,
  wall: 2.3,
  post: 0.15,
  umpak: { w: 0.36, h: 0.3, embed: 0.04 },
  beam: 0.12,
  span: 2,
  tepas: 1.4,
  rail: { h: 0.78, bar: 0.06, slat: 0.04, gap: 0.16 },
  over: 0.45,
  pitch: 0.62,
  stair: { w: 0.95, rise: 0.2, run: 0.27, stringer: 0.06, tread: 0.04 },
  wood: '#7d5a3b',
  beamWood: '#5c412b',
  plank: '#d9bf9a',
  stone: '#8d8a82',
  tile: '#b5523c',
  bilik: ['#d9be8a', '#efe6d2', '#c9a874'],
  roofs: ['ijuk', 'genteng'],
  stairs: ['depan', 'samping'],
  thick: { ijuk: 0.26, genteng: 0.14 },
} as const;
export const KOS = {
  room: 3,
  d: 4.2,
  base: 0.15,
  floor: 2.9,
  slab: 0.14,
  selasar: 1.3,
  column: 0.24,
  parapet: 0.7,
  over: 0.5,
  pitch: 0.45,
  rail: { h: 0.95, post: 0.05, pipe: 0.035, rows: 3, span: 1.5 },
  stair: { w: 1, gap: 0.12, rise: 0.18, run: 0.26, landing: 1.1, stringer: 0.07, tread: 0.05 },
  rooms: { min: 2, max: 6 },
  floors: [2, 3],
  roofs: ['datar', 'genteng'],
  walls: ['#f2e6cf', '#dfe8d8', '#f0d9c8', '#e3e6ec'],
  doors: ['#7a4a28', '#3f5f7a', '#5d6b3a'],
  trim: '#f3efe2',
  iron: '#33373b',
  concrete: '#bdb8ae',
  tile: '#a8473a',
  cloth: ['#d9534f', '#f0ad4e', '#5bc0de', '#f7f2e8', '#6c8e5a', '#9a6fb0'],
  ac: 0.35,
  jemuran: 0.5,
} as const;
export const TENDA = {
  w: 4.2,
  d: 3.2,
  front: 2.45,
  back: 2.15,
  post: 0.03,
  over: 0.25,
  valance: 0.22,
  curtain: 0.5,
  terpal: ['#2f6fb3', '#e07a2e', '#3f8f4a', '#c0392b'],
  stripe: '#f3ead6',
  steel: '#a3aab1',
  wood: '#8a6440',
  table: { l: 2.4, w: 0.6, h: 0.74, top: 0.04 },
  bench: { l: 2.4, w: 0.28, h: 0.44, top: 0.04, gap: 0.5 },
  cart: { w: 1.5, d: 0.75, h: 0.85, glass: 0.55, wheel: 0.28, body: '#c9473d' },
  tins: 2,
  glow: 2.6,
} as const;
export const SEAL = {
  models: ['building', 'farmhouse', 'warung', 'pos_ronda', 'rumah_panggung', 'kos'],
  reach: 2,
  walk: 4,
  min: 0.15,
  step: 0.1,
  inset: 0.6,
  overlap: 0.15,
  tuck: 0.05,
  soft: 0.12,
  votes: 2,
  between: 'paving',
  fill: { asphalt: 'paving', paving: 'paving', ceramic: 'paving', stone: 'stone', path: 'path', dirt: 'dirt' },
} as const;

export const APRON = { bite: 0.3, thick: 0.06, sink: 0.02, color: '#b5b0a6' } as const;

export const RUKO = {
  unit: 4,
  d: 9,
  base: 0.1,
  ground: 3.4,
  upper: 3,
  walk: 1.4,
  curb: 1,
  pilaster: { w: 0.3, d: 0.14, sink: 0.02 },
  band: { h: 0.18, d: 0.09 },
  canopy: { y: 3, slab: 0.14, over: 0.1 },
  shutter: { w: 3.2, h: 2.6, depth: 0.05, box: 0.3, guide: 0.06 },
  shelf: { rows: 3, depth: 0.3, goods: 5 },
  parapets: [0.7, 1.1, 1.5],
  cornice: { h: 0.12, d: 0.34 },
  sign: { lift: 0.42, width: 3.3 },
  looks: {
    walls: ['#f3efe2', '#e9d9b8', '#cfe2f0', '#f6d2bf', '#dfe9d6', '#e4e2dc', '#f2d0a4', '#d9d4ee'],
    shutters: ['#b9bfc4', '#8fa3ad', '#6f8f7a', '#9aa8b8', '#c9c2b0'],
    accents: ['#c9473d', '#2f6f9a', '#2f7d4f', '#d08a1e', '#7a3f8a', '#1f5f6f'],
    goods: ['#e04a5a', '#f2c94c', '#3f8f4a', '#3f7fc4', '#f08a4b', '#ffffff', '#8a5a36'],
    fronts: { tutup: 3, buka: 5, teralis: 2 },
    windows: ['lebar', 'nako', 'kupu', 'krepyak'],
  },
} as const;

export const MINIMARKET = {
  w: 10,
  d: 8,
  h: 3.8,
  base: 0.06,
  wall: 0.2,
  glass: { h: 2.6, sill: 0.35, mullion: 1.6, frame: 0.07 },
  door: { w: 1.8, h: 2.3 },
  fascia: { h: 0.95, d: 0.32 },
  teras: { d: 1.8, slab: 0.12, column: 0.24 },
  parking: { d: 2.6, slab: 0.08, line: 0.08, slots: 6, stop: 0.12, gap: 0.5 },
  aisles: 3,
  colors: { wall: '#f4f2ec', band: '#1f6f8b', stripe: '#f2a33a', floor: '#e8e4dc', shelf: '#d9dde0' },
} as const;

export const STREET_LAMP = {
  height: 4.8,
  base: 0.1,
  top: 0.055,
  sides: 8,
  plate: { size: 0.36, height: 0.04, bolts: 0.13 },
  arm: { reach: 1.45, rise: 0.5, radius: 0.04, segments: 8 },
  head: { length: 0.6, width: 0.24, height: 0.11 },
  metal: '#a8acaf',
  housing: '#55595d',
  lens: '#fff1d2',
} as const;
export const POWER_POLE = {
  height: 5.8,
  base: 0.15,
  top: 0.1,
  sides: 8,
  concrete: '#b3b0a7',
  arm: { length: 1.6, y: 5.45, size: 0.09 },
  insulators: [-0.65, 0, 0.65],
  insulator: { height: 0.2, radius: 0.055, sheds: 2, sides: 5 },
  cable: { y: 4.5, radius: 0.035, clamp: 0.12 },
  box: { w: 0.28, h: 0.38, d: 0.16, y: 2.6 },
  metal: '#a8acaf',
  porcelain: '#7a8f86',
} as const;
export const POWER_LINE = { sag: 0.5, segments: 6, wire: 0.012, cable: 0.026, color: '#1f2124' } as const;
export const FENCE = {
  span: 2.2,
  height: 0.95,
  post: 0.11,
  rails: [0.32, 0.72],
  rail: { h: 0.11, d: 0.045 },
  bamboo: { radius: 0.05, rail: 0.035, sides: 7, node: 0.4, tie: '#6f5a32', slat: { gap: 0.13, radius: 0.028, sides: 5, drop: 0.08 } },
  wall: { height: 1.1, depth: 0.22, plinth: 0.18, cap: 0.1, pier: 0.34, span: 2 },
  wood: '#c9a27a',
} as const;
export const BRIDGE = {
  deck: 0.1,
  guide: { reach: 0.6, cone: 0.9 },
  arch: { wood: 0.55, concrete: 0 },
  maxSlope: 0.42,
  landing: 0.9,
  minWidth: 1.6,
  plank: 0.32,
  thickness: 0.16,
  rail: 0.7,
  railInset: 0.06,
  postEvery: 1,
  styles: ['wood', 'concrete'],
  colors: { wood: '#9a6a3f', woodDark: '#6b4223', concrete: '#c9c4b8', concreteDark: '#8f8a80', stripe: '#2f2f33' },
} as const;
export const TRAVEL = { fadeMs: 260, holdMs: 450 } as const;
export const DIALOG = { cps: 40, historySize: 60 } as const;
export const OCCLUSION = {
  opacity: 0.3,
  speed: 5,
  margin: 0.4,
  fade: [
    'farmhouse',
    'building',
    'ruko',
    'minimarket',
    'tree',
    'pine',
    'bamboo',
    'banana',
    'partition',
    'wardrobe',
    'bookshelf',
    'kitchen',
    'fridge',
    'food_cart',
    'haystack',
    'sign',
    'street_lamp',
    'rumah_panggung',
    'kos',
    'warung_tenda',
  ],
} as const;
export const CHARACTER = { height: 1.6, turnSpeed: 16 } as const;
export const SWIM = { tread: 1.12, lie: 0.2, hip: 0.75, pitch: 0.95, blend: 7 } as const;
export const SLEEP = { pitch: -Math.PI / 2, lift: -0.05, along: 0.1, facing: 's' } as const;
export const WORLD_FOG = { near: 30, far: 70 } as const;
export const OBJECT_RULES = {
  spawn: ['id'],
  door: ['targetArea', 'targetSpawn'],
  hill: ['height'],
  waterfall: ['dir'],
  bridge: ['style'],
  interact: ['action'],
  npc_anchor: ['id'],
  zone: ['name'],
  road: [],
  bus_stop: ['stopId'],
  prop: ['model'],
  decor: ['type'],
} as const satisfies Record<string, readonly string[]>;
export const PROP_MODELS = [
  'farmhouse',
  'building',
  'tree',
  'pine',
  'bamboo',
  'banana',
  'bush',
  'rock',
  'fence',
  'strawberry_plot',
  'tea_row',
  'stairs',
  'haystack',
  'pot',
  'bench',
  'street_lamp',
  'power_pole',
  'power_line',
  'food_cart',
  'bulletin_board',
  'pos_ronda',
  'warung',
  'sign',
  'room',
  'partition',
  'wall_window',
  'wall_frame',
  'exit_door',
  'bed',
  'wardrobe',
  'desk',
  'chair',
  'sofa',
  'tv',
  'coffee_table',
  'rug',
  'bookshelf',
  'kitchen',
  'fridge',
  'dining_table',
  'vanity',
  'ruko',
  'minimarket',
  'rumah_panggung',
  'kos',
  'warung_tenda',
] as const;
export type PropModel = (typeof PROP_MODELS)[number];
export const PROP_ASSETS = {
  tree: ['trees/mango#mango_1', 'trees/mango#mango_2', 'trees/mango#mango_3', 'trees/ketapang#ketapang_1', 'trees/ketapang#ketapang_2'],
  pine: ['trees/pine#pine_1', 'trees/pine#pine_2', 'trees/pine#pine_3'],
  bamboo: ['trees/bamboo#bamboo_1', 'trees/bamboo#bamboo_2', 'trees/bamboo#bamboo_3'],
  banana: ['trees/banana#banana_1', 'trees/banana#banana_2', 'trees/banana#banana_3'],
  bush: ['trees/shrub#shrub_1', 'trees/shrub#shrub_2'],
  rock: [
    'polyhaven/rock_moss_set_01#rock_moss_set_01_rock01',
    'polyhaven/rock_moss_set_01#rock_moss_set_01_rock02',
    'polyhaven/rock_moss_set_01#rock_moss_set_01_rock03',
    'polyhaven/rock_moss_set_01#rock_moss_set_01_rock04',
    'polyhaven/rock_moss_set_01#rock_moss_set_01_rock05',
    'polyhaven/rock_moss_set_01#rock_moss_set_01_rock06',
    'polyhaven/rock_07',
  ],
  pot: ['trees/shrub#shrub_1', 'trees/shrub#shrub_2'],
} as const satisfies Partial<Record<PropModel, readonly string[]>>;
export interface FurniturePart {
  file: string;
  size: readonly [number, number, number];
  at?: readonly [number, number, number];
  yaw?: number;
}
export interface FurnitureSpec {
  tint?: string;
  color?: string;
  parts: readonly FurniturePart[];
}
const F = (name: string) => `furniture/${name}`;
export const FURNITURE = {
  bed: { tint: 'carpet', color: '#9cc8e8', parts: [{ file: F('bedSingle'), size: [1.3, 0.95, 2.1] }] },
  wardrobe: { tint: 'wood', parts: [{ file: F('bookcaseClosedDoors'), size: [1.4, 2.1, 0.6] }] },
  desk: {
    parts: [
      { file: F('desk'), size: [1.4, 0.78, 0.7] },
      { file: F('laptop'), size: [0.45, 0.32, 0.36], at: [0.25, 0.78, -0.05] },
      { file: F('books'), size: [0.32, 0.22, 0.22], at: [-0.42, 0.78, -0.12] },
    ],
  },
  chair: { tint: 'wood', parts: [{ file: F('chair'), size: [0.5, 0.95, 0.5] }] },
  sofa: { tint: 'carpet', color: '#5a7fa8', parts: [{ file: F('loungeSofa'), size: [2.2, 0.9, 0.9] }] },
  tv: {
    parts: [
      { file: F('cabinetTelevision'), size: [1.8, 0.55, 0.5] },
      { file: F('televisionModern'), size: [1.3, 0.85, 0.16], at: [0, 0.55, -0.06] },
    ],
  },
  coffee_table: { parts: [{ file: F('tableCoffee'), size: [1.1, 0.45, 0.6] }] },
  bookshelf: {
    parts: [
      { file: F('bookcaseOpen'), size: [1.2, 1.8, 0.4] },
      { file: F('books'), size: [0.5, 0.3, 0.26], at: [-0.25, 0.08, 0] },
      { file: F('books'), size: [0.45, 0.3, 0.26], at: [0.2, 0.92, 0], yaw: Math.PI },
      { file: F('books'), size: [0.5, 0.3, 0.26], at: [-0.2, 1.34, 0] },
    ],
  },
  kitchen: {
    parts: [
      { file: F('kitchenCabinet'), size: [0.6, 0.9, 0.65], at: [-0.9, 0, 0] },
      { file: F('kitchenStove'), size: [0.6, 0.9, 0.65], at: [-0.3, 0, 0] },
      { file: F('kitchenSink'), size: [0.6, 0.98, 0.65], at: [0.3, 0, 0] },
      { file: F('kitchenCabinet'), size: [0.6, 0.9, 0.65], at: [0.9, 0, 0] },
      { file: F('kitchenCabinetUpper'), size: [1.2, 0.6, 0.35], at: [-0.6, 1.55, -0.15] },
      { file: F('kitchenCabinetUpper'), size: [1.2, 0.6, 0.35], at: [0.6, 1.55, -0.15] },
    ],
  },
  fridge: { parts: [{ file: F('kitchenFridge'), size: [0.75, 1.8, 0.7] }] },
  dining_table: {
    parts: [
      { file: F('table'), size: [1.6, 0.78, 0.9] },
      { file: F('chair'), size: [0.5, 0.95, 0.5], at: [-0.45, 0, -0.72] },
      { file: F('chair'), size: [0.5, 0.95, 0.5], at: [0.45, 0, -0.72] },
      { file: F('chair'), size: [0.5, 0.95, 0.5], at: [-0.45, 0, 0.72], yaw: Math.PI },
      { file: F('chair'), size: [0.5, 0.95, 0.5], at: [0.45, 0, 0.72], yaw: Math.PI },
    ],
  },
  vanity: {
    tint: 'wood',
    color: '#f4e3d3',
    parts: [
      { file: F('sideTableDrawers'), size: [1.1, 0.75, 0.45] },
      { file: F('bathroomMirror'), size: [0.6, 0.9, 0.1], at: [0, 0.75, -0.17] },
    ],
  },
  rug: { tint: 'carpet', color: '#c9473d', parts: [{ file: F('rugRectangle'), size: [2, 0.02, 1.5] }] },
} as const satisfies Partial<Record<PropModel, FurnitureSpec>>;
export const ASSET_LOOK = {
  colors: {
    leafsGreen: '#5c9a45',
    leafsDark: '#3d7448',
    woodBark: '#7a5436',
    woodBarkDark: '#5e4232',
    grass: '#5a9a48',
    stone: '#9c988f',
    dirt: '#8a6a48',
    wood: '#a0703f',
    woodDark: '#6e4a2c',
    _defaultMat: '#7a5436',
  } as Record<string, string>,
  size: { tree: 4, pine: 6, bamboo: 7, banana: 3, bush: 0.9, flower: 0.35, rock: 1.3, pot: 0.5 },
  textures: {
    leafsGreen: { texture: 'leaves', tint: '#c4e0a8' },
    leafsDark: { texture: 'leaves', tint: '#9cc0a0' },
    grass: { texture: 'leaves', tint: '#d0e8b8' },
    woodBark: { texture: 'bark', tint: '#ffffff' },
    woodBarkDark: { texture: 'bark', tint: '#d8c8c0' },
    _defaultMat: { texture: 'bark', tint: '#ffffff' },
    stone: { texture: 'rock', tint: '#ffffff' },
    wood: { texture: 'woodFine', tint: '#ffe6c8', density: 1.2 },
    woodDark: { texture: 'woodFine', tint: '#9a7660', density: 1.2 },
    carpet: { texture: 'fabric', density: 2 },
    carpetWhite: { texture: 'fabric', density: 2 },
    carpetDarker: { texture: 'fabric', density: 2 },
  } as Record<string, { texture: 'leaves' | 'bark' | 'rock' | 'planks' | 'woodFine' | 'fabric'; tint?: string; density?: number }>,
  metals: ['metal', 'metalLight', 'metalMedium', 'metalDark'] as readonly string[],
  uvDensity: 3,
  jitter: 0.12,
} as const;
export const TEA_ROW = { blob: 0.7, height: 0.8, width: 1, lift: 0.34, tint: '#b8e07e', jitter: 0.05 } as const;
export const POT = {
  height: 0.36,
  bottom: 0.12,
  top: 0.19,
  lip: 0.03,
  segments: 16,
  clay: ['#b4643f', '#9a4f31', '#c98a62'],
  soil: '#3f2c1e',
  plant: 0.42,
  flowers: 6,
  bushFlowers: 5,
  flowerSize: 0.13,
} as const;
export const AREA_IDS = [
  'sandbox',
  'bandung',
  'dago',
  'cihampelas',
  'braga',
  'gedung_sate',
  'alun_alun',
  'pasar_baru',
  'ciwidey',
  'situ_patenggang',
  'tangkuban',
  'udjo',
  'kampus',
  'sekolah',
  'bulan_madu',
  'kos_a',
  'rumah_pemain',
  'rumah_kang_asep',
  'toko_bibit',
  'kandang_sapi',
  'warung_buahbatu',
] as const;
export const GRID_OVERLAY = {
  radius: 4,
  reach: 0.8,
  lift: 0.035,
  cell: 0.5,
  flat: 0.25,
  line: 1.4,
  opacity: 0.55,
  fill: 0.32,
  colors: { line: '#fffaf0', ok: '#9be27a', bad: '#ff7a6b' },
} as const;
export const DEBUG = {
  fpsWindow: 0.5,
  panelHz: 4,
  lift: 0.03,
  boxHeight: 1.2,
  colors: { grid: '#ffffff', collision: '#ff4a4a', cliff: '#ffa030', deep: '#3a7dff', body: '#ffe14a' },
  gridOpacity: 0.35,
} as const;
