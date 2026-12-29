import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Box3, Mesh, Vector3, type Matrix4, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { stubCanvas } from './support/faces';
import { GROUND_LAYERS } from '../src/config/ground';
import { SEAL } from '../src/config/world';
import { elevation } from '../src/world/map/logic';
import { tileHash } from '../src/world/map/terrain';
import { PROP_FACTORIES, isPropModel } from '../src/world/props/registry';
import { loadBaked, type LoadedArea } from '../src/world/vector/load';
import { streamIndexSchema } from '../src/world/vector/schema';
import { lotsOf, sideGaps } from '../src/world/vector/seal';
import { flat } from '../src/world/map/pages';
import { streamChunk } from '../src/world/vector/pack';
import { chunkFile, joinBaked } from '../src/world/vector/stream';
import { readChunk } from './world-files';

const worldDir = join(import.meta.dirname, '..', 'public', 'assets', 'world');
const GROUNDED = new Set<string>([...SEAL.models, 'ruko', 'minimarket']);

const readWorld = (id: string): unknown => {
  const json: unknown = JSON.parse(readFileSync(join(worldDir, `${id}.json`), 'utf8'));
  const index = streamIndexSchema.safeParse(json);
  if (!index.success) return json;
  const chunk = (cx: number, cz: number) => streamChunk(readChunk(chunkFile(id, cx, cz)));
  return joinBaked(
    index.data,
    index.data.chunks.map((c) => chunk(c.cx, c.cz)),
  );
};
const areas = readdirSync(worldDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => loadBaked(readWorld(f.slice(0, -'.json'.length))).loaded)
  .filter((a): a is LoadedArea => a !== null);

const layerAt = ({ field, splat: cells }: LoadedArea, x: number, z: number) => {
  const splat = flat(cells);
  const k = (Math.round(z / field.cell) * (field.cols + 1) + Math.round(x / field.cell)) * 3;
  return GROUND_LAYERS[(splat[k + 2] ?? 0) > 127 ? (splat[k + 1] ?? 0) : (splat[k] ?? 0)] ?? 'grass';
};

interface Contact {
  poke: number;
  float: number;
}

function contactOf(loaded: LoadedArea, prop: Object3D, base: number): Contact {
  const ground = { ...loaded.area, field: loaded.field };
  const parts: { b: Box3; local: Box3; inv: Matrix4 }[] = [];
  const foot = new Box3();
  prop.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    const mesh = n as Mesh;
    const b = new Box3().setFromObject(mesh);
    if (b.min.y - base > 0.15 || b.max.y - b.min.y < 0.005) return;
    mesh.geometry.computeBoundingBox();
    const local = mesh.geometry.boundingBox;
    if (!local) return;
    foot.union(b);
    parts.push({ b, local, inv: mesh.matrixWorld.clone().invert() });
  });
  let poke = 0;
  let float = 0;
  for (let x = foot.min.x; x <= foot.max.x; x += 0.25)
    for (let z = foot.min.z; z <= foot.max.z; z += 0.25) {
      let bottom = Infinity;
      let top = -Infinity;
      for (const { b, local, inv } of parts) {
        const p = new Vector3(x, (b.min.y + b.max.y) / 2, z).applyMatrix4(inv);
        if (p.x < local.min.x || p.x > local.max.x || p.z < local.min.z || p.z > local.max.z) continue;
        bottom = Math.min(bottom, b.min.y);
        top = Math.max(top, b.max.y);
      }
      if (bottom === Infinity) continue;
      const t = elevation(ground, x, z);
      poke = Math.max(poke, t - top);
      float = Math.max(float, bottom - t);
    }
  return { poke, float };
}

describe('semua bangunan menapak tanah dengan halus (P1B-28)', () => {
  beforeAll(() => {
    stubCanvas();
  });

  it('tanah tidak menyembul di atas lantai/alas & bangunan tidak melayang', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const loaded of areas)
      for (const o of loaded.area.objects) {
        if (o.kind !== 'prop' || !isPropModel(o.props.model) || !GROUNDED.has(o.props.model)) continue;
        const x = o.x + o.w / 2;
        const z = o.y + o.h / 2;
        const prop = PROP_FACTORIES[o.props.model](o.props, tileHash(Math.round(x * 4), Math.round(z * 4), 7));
        const base = elevation({ ...loaded.area, field: loaded.field }, x, z);
        prop.position.set(x, base, z);
        prop.rotation.y = (-Number(o.props.rotation ?? 0) * Math.PI) / 180;
        prop.updateMatrixWorld(true);
        const { poke, float } = contactOf(loaded, prop, base);
        checked++;
        if (poke > 0.003 || float > 0.03)
          bad.push(
            `${loaded.area.id} ${o.props.model} (${x.toFixed(1)},${z.toFixed(1)}) menyembul ${poke.toFixed(3)} melayang ${float.toFixed(3)}`,
          );
      }
    expect(checked).toBeGreaterThan(40);
    expect(bad).toEqual([]);
  });

  it('tidak ada jalur rumput tanggung antara bangunan & paving/aspal/setapak/bangunan lain', () => {
    const bad: string[] = [];
    for (const loaded of areas) {
      const lots = lotsOf(loaded.area.objects, loaded.area.collisions);
      for (const lot of lots)
        for (const [side, { gap, material }] of sideGaps(lot, lots, (x, z) => layerAt(loaded, x, z), loaded.field.cell + 0.1))
          bad.push(
            `${loaded.area.id} (${lot.x.toFixed(1)},${lot.y.toFixed(1)}) sisi ${side}: rumput ${gap.toFixed(1)} m sebelum ${material}`,
          );
    }
    expect(bad).toEqual([]);
  });
});
