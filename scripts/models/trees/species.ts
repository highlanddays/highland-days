import type { Species } from './skeleton.ts';

export interface TreeKind {
  species: Species;
  leaf: string;
  bark: string;
  variants: number;
  cluster: { leaves: [number, number]; length: [number, number]; spread: [number, number]; shade: [number, number] };
}

const twigLevel = { segments: 3, radial: 3, curve: 0.5, lift: 0.08, radius: 0.55 } as const;

export const TREE_KINDS: Record<string, TreeKind> = {
  mango: {
    leaf: 'LeafSet022',
    bark: 'Bark014',
    variants: 3,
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
      leaves: { level: 2, perBranch: [14, 18], size: [1.4, 1.9], along: [0.1, 1], tilt: 0.3 },
      bark: { tile: 0.9 },
      cells: 4,
    },
  },
  ketapang: {
    leaf: 'LeafSet024',
    bark: 'Bark012',
    variants: 2,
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
      leaves: { level: 1, perBranch: [12, 16], size: [1.25, 1.65], along: [0.3, 1], tilt: 0.55 },
      bark: { tile: 0.9 },
      cells: 4,
    },
  },
  shrub: {
    leaf: 'LeafSet024',
    bark: 'Bark014',
    variants: 2,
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
      leaves: { level: 1, perBranch: [9, 12], size: [0.55, 0.8], along: [0.15, 1], tilt: 0.3 },
      bark: { tile: 0.6 },
      cells: 4,
    },
  },
};

export interface TreeJob {
  stem: string;
  name: string;
  kind: TreeKind;
  variant: number;
}

export function treeJobs(dir: string, kinds: readonly string[]): TreeJob[] {
  return kinds.flatMap((name) => {
    const kind = TREE_KINDS[name];
    if (!kind) throw new Error(`jenis pohon ${name} tidak ada di TREE_KINDS`);
    return Array.from({ length: kind.variants }, (_, variant) => ({ stem: `${dir}/${name}_${String(variant + 1)}`, name, kind, variant }));
  });
}
