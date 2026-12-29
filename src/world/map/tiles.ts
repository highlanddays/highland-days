export interface TerrainCodes {
  readonly codes: Uint8Array;
  readonly layers: readonly string[];
  readonly water: number;
}

export type TerrainTiles = readonly string[] | TerrainCodes;

export interface TileNumbers {
  readonly length: number;
  [i: number]: number;
}

export interface TileFlags {
  readonly length: number;
  [i: number]: boolean | number;
}

export const terrainCodes = (layers: readonly string[], codes: Uint8Array): TerrainCodes => ({
  codes,
  layers,
  water: layers.indexOf('water'),
});

export function kindAt(t: TerrainTiles, i: number): string | undefined {
  if (Array.isArray(t)) return (t as readonly string[])[i];
  const { codes, layers } = t as TerrainCodes;
  const c = codes[i];
  return c === undefined ? undefined : layers[c];
}

export function wetTile(t: TerrainTiles, i: number): boolean {
  if (Array.isArray(t)) return (t as readonly string[])[i] === 'water';
  const { codes, water } = t as TerrainCodes;
  return codes[i] === water;
}

export const terrainSize = (t: TerrainTiles): number => (Array.isArray(t) ? t.length : (t as TerrainCodes).codes.length);

export function terrainList(t: TerrainTiles): string[] {
  const out: string[] = [];
  for (let i = 0; i < terrainSize(t); i++) out.push(kindAt(t, i) ?? 'grass');
  return out;
}

export function farmAt(f: TileFlags, i: number): boolean {
  const v = f[i];
  return v === true || v === 1;
}

export const tileBytes = (area: {
  terrain: TerrainTiles;
  heights: TileNumbers;
  farmable: TileFlags;
  flow?: ArrayBufferView;
  sea?: ArrayBufferView;
}): number =>
  [Array.isArray(area.terrain) ? null : (area.terrain as TerrainCodes).codes, area.heights, area.farmable, area.flow, area.sea].reduce(
    (n, a) => n + (a && ArrayBuffer.isView(a) ? a.byteLength : 0),
    0,
  );
