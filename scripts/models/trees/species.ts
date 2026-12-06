import type { LodLevel, Species } from './skeleton.ts';

export interface TreeKind {
  species: Species;
  leaf: string;
  bark: string;
  variants: number;
  lod: boolean;
  cluster: {
    leaves: [number, number];
    length: [number, number];
    spread: [number, number];
    shade: [number, number];
    twig?: readonly [number, number, number];
  };
}

const twigLevel = { segments: 3, radial: 3, curve: 0.5, lift: 0.08, radius: 0.55 } as const;

export const MAX_LEAF_OVERDRAW = 35;

export const TREE_LODS: readonly LodLevel[] = [
  { maxLevel: 1, every: 3, grow: 1.6, radial: 0.5, stride: 2 },
  { maxLevel: 0, every: 12, grow: 2.6, radial: 0.34, stride: 3 },
];

export const TREE_KINDS: Record<string, TreeKind> = {
  mango: {
    leaf: 'LeafSet022',
    bark: 'Bark014',
    variants: 3,
    lod: true,
    cluster: { leaves: [12, 16], length: [0.3, 0.4], spread: [45, 80], shade: [0.82, 1.08] },
    species: {
      seed: 11,
      height: [2.2, 2.7],
      radius: [0.3, 0.36],
      lean: 0.18,
      levels: [
        { children: [1, 1], start: [0, 0], angle: [0, 0], length: [1, 1], radius: 1, segments: 6, radial: 9, curve: 0.18, lift: 0.04 },
        {
          children: [5, 7],
          start: [0.6, 0.95],
          angle: [35, 58],
          length: [1.0, 1.3],
          radius: 0.62,
          segments: 5,
          radial: 7,
          curve: 0.28,
          lift: 0.08,
        },
        {
          children: [5, 7],
          start: [0.25, 0.95],
          angle: [35, 60],
          length: [0.5, 0.65],
          radius: 0.55,
          segments: 4,
          radial: 4,
          curve: 0.4,
          lift: 0.06,
        },
        { ...twigLevel, children: [3, 4], start: [0.4, 0.95], angle: [30, 55], length: [0.45, 0.6] },
      ],
      leaves: { level: 2, perBranch: [1, 2], size: [1.2, 1.6], along: [0.1, 1], tilt: 0.3 },
      bark: { tile: 0.9 },
      cells: 4,
    },
  },
  ketapang: {
    leaf: 'LeafSet024',
    bark: 'Bark012',
    variants: 2,
    lod: true,
    cluster: { leaves: [9, 12], length: [0.3, 0.4], spread: [55, 85], shade: [0.82, 1.08] },
    species: {
      seed: 23,
      height: [4.2, 5.0],
      radius: [0.26, 0.3],
      lean: 0.08,
      levels: [
        { children: [1, 1], start: [0, 0], angle: [0, 0], length: [1, 1], radius: 1, segments: 7, radial: 8, curve: 0.08, lift: 0.05 },
        {
          children: [9, 12],
          start: [0.35, 0.95],
          angle: [70, 85],
          length: [0.45, 0.65],
          radius: 0.5,
          segments: 4,
          radial: 5,
          curve: 0.25,
          lift: 0.0,
        },
        { ...twigLevel, children: [4, 6], start: [0.3, 0.95], angle: [40, 70], length: [0.35, 0.5], lift: 0.02 },
      ],
      leaves: { level: 1, perBranch: [3, 5], size: [1.3, 1.7], along: [0.3, 1], tilt: 0.55 },
      bark: { tile: 0.9 },
      cells: 4,
    },
  },
  pine: {
    leaf: 'LeafSet019',
    bark: 'Bark014',
    variants: 3,
    lod: true,
    cluster: { leaves: [7, 9], length: [0.4, 0.5], spread: [25, 55], shade: [1.0, 1.2] },
    species: {
      seed: 53,
      height: [6.5, 8],
      radius: [0.24, 0.3],
      lean: 0.04,
      levels: [
        { children: [1, 1], start: [0, 0], angle: [0, 0], length: [1, 1], radius: 1, segments: 8, radial: 9, curve: 0.04, lift: 0.05 },
        {
          children: [16, 22],
          start: [0.42, 0.97],
          angle: [78, 98],
          length: [0.26, 0.36],
          radius: 0.32,
          segments: 3,
          radial: 4,
          curve: 0.15,
          lift: -0.02,
          taper: 0.75,
        },
        { ...twigLevel, children: [3, 4], start: [0.3, 0.95], angle: [35, 60], length: [0.4, 0.6] },
      ],
      leaves: { level: 1, perBranch: [5, 7], size: [0.6, 0.78], along: [0.15, 1], tilt: 0.12 },
      bark: { tile: 0.9 },
      cells: 4,
    },
  },
  bamboo: {
    leaf: 'BambooLeaf',
    bark: 'BambooCulm',
    variants: 3,
    lod: true,
    cluster: { leaves: [9, 12], length: [0.44, 0.54], spread: [50, 95], shade: [0.95, 1.15], twig: [120, 128, 64] },
    species: {
      seed: 61,
      height: [6.5, 8.5],
      radius: [0.045, 0.06],
      lean: 0.08,
      clump: { count: [9, 13], spread: 0.55, lean: 0.38 },
      levels: [
        {
          children: [1, 1],
          start: [0, 0],
          angle: [0, 0],
          length: [1, 1],
          radius: 1,
          segments: 10,
          radial: 6,
          curve: 0.03,
          lift: -0.05,
          shrink: 0.45,
        },
        {
          children: [11, 15],
          start: [0.38, 0.97],
          angle: [45, 72],
          length: [0.14, 0.22],
          radius: 0.35,
          segments: 2,
          radial: 3,
          curve: 0.2,
          lift: -0.04,
          taper: 0.3,
        },
        { ...twigLevel, children: [3, 4], start: [0.3, 0.95], angle: [30, 55], length: [0.5, 0.7] },
      ],
      leaves: { level: 1, perBranch: [2, 3], size: [0.85, 1.1], along: [0.2, 1], tilt: -0.1 },
      bark: { tile: 0.4 },
      cells: 4,
    },
  },
  banana: {
    leaf: 'BananaLeaf',
    bark: 'BananaStem',
    variants: 3,
    lod: false,
    cluster: { leaves: [1, 1], length: [1, 1], spread: [0, 0], shade: [1, 1] },
    species: {
      seed: 67,
      height: [2.0, 2.6],
      radius: [0.14, 0.17],
      lean: 0.12,
      levels: [
        {
          children: [1, 1],
          start: [0, 0],
          angle: [0, 0],
          length: [1, 1],
          radius: 1,
          segments: 5,
          radial: 9,
          curve: 0.05,
          lift: 0.02,
          shrink: 0.35,
        },
        {
          children: [8, 10],
          start: [0.9, 1],
          angle: [18, 62],
          length: [0.85, 1.05],
          radius: 0.2,
          segments: 7,
          radial: 3,
          curve: 0.05,
          lift: -0.2,
          taper: 0.05,
        },
      ],
      leaves: { level: 1, perBranch: [0, 0], size: [1, 1], along: [0, 1], tilt: 0 },
      blades: { level: 1, width: [0.6, 0.75], petiole: 0.12, fold: 0.18 },
      bark: { tile: 0.8 },
      cells: 4,
    },
  },
  shrub: {
    leaf: 'LeafSet024',
    bark: 'Bark014',
    variants: 2,
    lod: false,
    cluster: { leaves: [10, 14], length: [0.28, 0.36], spread: [40, 75], shade: [0.82, 1.08] },
    species: {
      seed: 37,
      height: [0.25, 0.35],
      radius: [0.04, 0.05],
      lean: 0.2,
      levels: [
        { children: [1, 1], start: [0, 0], angle: [0, 0], length: [1, 1], radius: 1, segments: 2, radial: 5, curve: 0.2, lift: 0.0 },
        {
          children: [6, 9],
          start: [0.4, 1],
          angle: [25, 65],
          length: [2.2, 3.2],
          radius: 0.7,
          segments: 4,
          radial: 4,
          curve: 0.35,
          lift: 0.05,
        },
        { ...twigLevel, children: [3, 5], start: [0.2, 0.95], angle: [30, 60], length: [0.35, 0.5] },
      ],
      leaves: { level: 1, perBranch: [4, 5], size: [0.6, 0.85], along: [0.15, 1], tilt: 0.3 },
      bark: { tile: 0.6 },
      cells: 4,
    },
  },
};

export interface TreeJob {
  stem: string;
  name: string;
  kind: TreeKind;
}

export function treeJobs(dir: string, kinds: readonly string[]): TreeJob[] {
  return kinds.map((name) => {
    const kind = TREE_KINDS[name];
    if (!kind) throw new Error(`jenis pohon ${name} tidak ada di TREE_KINDS`);
    return { stem: `${dir}/${name}`, name, kind };
  });
}
