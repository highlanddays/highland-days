export const modelFile = (base: string, size: number): string => `${base}-${String(size)}.glb`;

export const MODEL_PIPELINE = {
  source: 'assets-src/models',
  output: 'public/assets/models',
  generated: { dir: 'trees', kinds: ['mango', 'ketapang', 'pine', 'bamboo', 'banana', 'shrub'] as readonly string[] },
  plants: { dir: 'plants', kinds: ['strawberry'] as readonly string[] },
  simplify: {
    'polyhaven/rock_moss_set_01': 0.045,
    'polyhaven/rock_07': 0.04,
  } as Readonly<Record<string, number>>,
  simplifyError: 0.01,
  triangles: {
    'kos/ac_outdoor': 250,
    'kos/broom': 120,
    'kos/bench': 300,
    'kos/hose': 300,
    'kos/toren_tower': 1500,
    'kos/chair_monobloc': 300,
    'kos/crate_plastic': 150,
    'kos/gallon': 150,
    'kos/lpg_small': 150,
    'kos/potted_plant_01': 500,
    'kos/potted_plant_02': 500,
    'kos/power_box': 100,
    'kos/trash_can': 200,
    'kos/wall_lamp': 120,
    'vehicles/scooter_vino': 4000,
    'vehicles/scooter_pcx': 6000,
    'vehicles/scooter_vario': 3000,
    'vehicles/sport_rxking': 4000,
    'vehicles/bebek_supra': 4000,
    'vehicles/scooter_classic': 3000,
    'street/food_cart': 6000,
    'street/fence_wood': 400,
    'street/sign_hanging': 900,
    'street/bench_park': 1200,
  } as Readonly<Record<string, number>>,
  triangleError: 1,
  sloppyAbove: 1.5,
  nodes: { 'kos/ac_outdoor': /^exterior_aircon_unit$/, 'kos/trash_can': /^metal_trash_can_rust/ } as Readonly<Record<string, RegExp>>,
  tinyTriangles: 64,
  glass: { tint: 0.35, roughness: 0.08 },
  join: ['street/'] as readonly string[],
  bare: {
    'street/food_cart': {
      glass: ['color', 'surface', 'normal'],
      translucent: ['surface', 'normal'],
      props: ['surface', 'normal'],
      gerobak_mat: ['surface', 'normal'],
    },
    'street/bench_park': { DefaultMaterial: ['normal'] },
    'street/fence_wood': { wooden_fence: ['normal'] },
    'street/sign_hanging': { medieval_signboard_01: ['normal'] },
  } as Readonly<Record<string, Readonly<Record<string, readonly ('color' | 'surface' | 'normal')[]>>>>,
  materialCap: { 'street/food_cart': { translucent: 128, props: 256 } } as Readonly<Record<string, Readonly<Record<string, number>>>>,
  bareSurface: { roughness: 0.8, metalness: 0 },
  palette: { prefixes: ['vehicles/', 'kos/'] as readonly string[], blockSize: 4, min: 2 },
  repairRoughness: 0.45,
  textureCap: {
    'street/bench_park': 256,
    'street/fence_wood': 256,
    'street/sign_hanging': 256,
    'street/notice_board': 256,
    'kos/': 512,
    'vehicles/': 1024,
    'street/': 512,
  } as Readonly<Record<string, number>>,
} as const;

export const AVATAR_PIPELINE = {
  source: 'assets-src/avatars',
  specs: 'scripts/blender/specs',
  output: 'avatars',
  cap: 1024,
  triangles: { 512: 10_000 } as Readonly<Partial<Record<number, number>>>,
  bones: [
    'hips',
    'spine',
    'chest',
    'neck',
    'head',
    ...(['left', 'right'] as const).flatMap((side) =>
      (['UpperLeg', 'LowerLeg', 'Foot', 'UpperArm', 'LowerArm', 'Hand'] as const).map((limb) => `${side}${limb}`),
    ),
  ] as readonly string[],
  meta: {
    name: 'Highland Days',
    authors: ['Highland Days', 'Meshy (dibuat dengan Meshy)'],
    otherLicenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    creditNotation: 'required',
  },
} as const;

export const textureCapOf = (stem: string): number | null =>
  Object.entries(MODEL_PIPELINE.textureCap).find(([prefix]) => stem.startsWith(prefix))?.[1] ?? null;

export interface ModelSource {
  from: 'polyhaven' | 'sketchfab';
  id: string;
}

export const MODEL_SOURCES: Readonly<Record<string, ModelSource>> = {
  'kos/ac_outdoor': { from: 'polyhaven', id: 'exterior_aircon_unit' },
  'kos/potted_plant_01': { from: 'polyhaven', id: 'potted_plant_01' },
  'kos/potted_plant_02': { from: 'polyhaven', id: 'potted_plant_02' },
  'kos/chair_monobloc': { from: 'polyhaven', id: 'plastic_monobloc_chair_01' },
  'kos/gallon': { from: 'polyhaven', id: 'plastic_bottle_gallon' },
  'kos/lpg_small': { from: 'polyhaven', id: 'small_lpg_tank' },
  'kos/crate_plastic': { from: 'polyhaven', id: 'plastic_crate_01' },
  'kos/power_box': { from: 'polyhaven', id: 'power_box_01' },
  'kos/wall_lamp': { from: 'polyhaven', id: 'industrial_wall_lamp' },
  'kos/trash_can': { from: 'polyhaven', id: 'metal_trash_can' },
  'kos/broom': { from: 'polyhaven', id: 'plastic_broom' },
  'kos/bench': { from: 'polyhaven', id: 'painted_wooden_bench' },
  'kos/hose': { from: 'polyhaven', id: 'garden_hose_wall_mounted_01' },
  'kos/toren_tower': { from: 'sketchfab', id: '9abebc28614d4fbba347a9106dbf52bf' },
  'vehicles/scooter_classic': { from: 'sketchfab', id: '53474287ff1045e49f82819f50b8736f' },
  'vehicles/scooter_vino': { from: 'sketchfab', id: '2205f4e69bc64df3aab03c71ab9d7492' },
  'vehicles/scooter_pcx': { from: 'sketchfab', id: 'cb4b2c153e204b88bd3848af1157eb47' },
  'vehicles/scooter_vario': { from: 'sketchfab', id: '6c67aa3f3c60455ba12780f442c65a81' },
  'vehicles/bebek_supra': { from: 'sketchfab', id: '6d61abb3aa3a4161bda31ef783111015' },
  'vehicles/sport_rxking': { from: 'sketchfab', id: '1a03937080774b629aa8f0a4fcd0be9e' },
  'street/food_cart': { from: 'sketchfab', id: 'bca4551289cb456dbf2de4ed91e4acfc' },
  'street/fence_wood': { from: 'sketchfab', id: '43f8b3127fba4800bfc3f36078393e87' },
  'street/notice_board': { from: 'sketchfab', id: 'c7253f06bb8c49b0afcd60a509a8240c' },
  'street/sign_hanging': { from: 'sketchfab', id: '041875fc81324c99beb4958ed6fff13e' },
  'street/bench_park': { from: 'sketchfab', id: 'fd4d821a9e5f46cab786d4530133fc30' },
};
