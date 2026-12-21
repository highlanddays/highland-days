import { Box3, Mesh, Vector3, type BufferGeometry, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import { release } from '../../render/segments';
import { ASSET_LOOK, FAR_VIEW } from '../../config/world';
import { logger } from '../../core/logger';
import { heightAt } from '../map/height';
import type { MapObject } from '../map/logic';
import { tileHash } from '../map/terrain';
import { PROP_FACTORIES, isPropModel } from '../props/registry';
import type { FarField } from './logic';
import { hexRgb, type Rgb, type Shape } from './shapes';

const RULES = FAR_VIEW.shapes;
const HOUSES: readonly string[] = RULES.houses;
const TREES: Readonly<Record<string, { kind: 'cone' | 'blob'; width: number; leaves: string }>> = RULES.trees;
const SIZES: Readonly<Record<string, number>> = ASSET_LOOK.size;

const hex = (v: unknown): Rgb | null => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? hexRgb(v) : null);

function tone(node: Object3D): { color: Rgb; textured: boolean } | null {
  if (!(node instanceof Mesh)) return null;
  const list = (Array.isArray(node.material) ? node.material : [node.material]) as Material[];
  const m = list[0] as MeshStandardMaterial | undefined;
  if (!m?.color) return null;
  return { color: [m.color.r, m.color.g, m.color.b], textured: m.map !== null };
}

function dispose(root: Object3D): void {
  root.traverse((n) => {
    if (n instanceof Mesh) release(n.geometry as BufferGeometry);
  });
}

function house(o: MapObject, far: FarField): Shape | null {
  const model = o.props.model;
  if (!isPropModel(model)) return null;
  const x = o.x + o.w / 2;
  const z = o.y + o.h / 2;
  let prop: Object3D;
  try {
    prop = PROP_FACTORIES[model](o.props, tileHash(Math.round(x * 4), Math.round(z * 4), 7));
  } catch (error) {
    logger.warn(error);
    return null;
  }
  prop.updateMatrixWorld(true);
  const box = new Box3().setFromObject(prop);
  const pick: { top: { y: number; c: Rgb } | null; body: { score: number; c: Rgb } | null } = { top: null, body: null };
  prop.traverse((n) => {
    const t = tone(n);
    if (!t) return;
    const b = new Box3().setFromObject(n);
    const size = b.getSize(new Vector3());
    if (!pick.top || b.max.y > pick.top.y) pick.top = { y: b.max.y, c: t.textured ? hexRgb(RULES.roof) : t.color };
    const score = b.max.y <= box.min.y + (box.max.y - box.min.y) * RULES.eave + 0.2 ? (size.x + size.z) * size.y : 0;
    if (!pick.body || score > pick.body.score) pick.body = { score, c: t.textured ? hexRgb(RULES.wall) : t.color };
  });
  dispose(prop);
  if (box.isEmpty()) return null;
  const turn = (-Number(o.props.rotation ?? 0) * Math.PI) / 180;
  const c = box.getCenter(new Vector3());
  const cx = x + c.x * Math.cos(turn) + c.z * Math.sin(turn);
  const cz = z - c.x * Math.sin(turn) + c.z * Math.cos(turn);
  return {
    kind: 'house',
    x: cx,
    z: cz,
    y: heightAt(far.field, x, z) + box.min.y - RULES.sink,
    w: box.max.x - box.min.x,
    d: box.max.z - box.min.z,
    h: box.max.y - box.min.y,
    turn,
    body: hex(o.props.wallColor) ?? hex(o.props.wall) ?? hex(o.props.bilik) ?? pick.body?.c ?? hexRgb(RULES.wall),
    top: hex(o.props.roofColor) ?? hex(o.props.terpal) ?? pick.top?.c ?? hexRgb(RULES.roof),
    eave: RULES.eave,
  };
}

function tree(o: MapObject, far: FarField): Shape | null {
  const model = String(o.props.model);
  const look = TREES[model];
  const size = SIZES[model];
  if (!look || size === undefined) return null;
  const scale = typeof o.props.scale === 'number' ? o.props.scale : 1;
  const h = size * scale;
  const x = o.x + o.w / 2;
  const z = o.y + o.h / 2;
  return {
    kind: look.kind,
    x,
    z,
    y: heightAt(far.field, x, z) - RULES.sink,
    w: h * look.width,
    d: h * look.width,
    h,
    turn: tileHash(Math.round(x * 4), Math.round(z * 4), 3) * Math.PI,
    body: hexRgb(RULES.bark),
    top: hexRgb(look.leaves),
    eave: RULES.eave,
  };
}

export function silhouettes(objects: readonly MapObject[], far: FarField): { at: { x: number; z: number }; shape: Shape }[] {
  const out: { at: { x: number; z: number }; shape: Shape }[] = [];
  for (const o of objects) {
    if (o.kind !== 'prop') continue;
    const model = String(o.props.model);
    const shape = HOUSES.includes(model) ? house(o, far) : model in TREES ? tree(o, far) : null;
    if (shape) out.push({ at: { x: o.x + o.w / 2, z: o.y + o.h / 2 }, shape });
  }
  return out;
}
