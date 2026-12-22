import { InstancedMesh, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { glowOf } from '../render/glow';
import { FLOAT } from './props/boat';
import { EXIT_MARK } from './props/furniture';
import type { CartPart } from './props/logic';

interface Point {
  x: number;
  y: number;
  z: number;
}

export interface SceneNodes {
  props: Object3D[];
  owned: Mesh[];
  flowers: Object3D[];
  reeds: Object3D[];
  rocks: InstancedMesh[];
  carts: { mesh: Mesh; part: CartPart; x: number; z: number }[];
  lamps: Point[];
  exits: { node: Object3D; x: number; z: number }[];
  floats: Object3D[];
  glowing: Material[];
}

const empty = (): SceneNodes => ({
  props: [],
  owned: [],
  flowers: [],
  reeds: [],
  rocks: [],
  carts: [],
  lamps: [],
  exits: [],
  floats: [],
  glowing: [],
});

const isChunk = (node: Object3D): boolean => node.name.startsWith('chunk:');

function visit(n: Object3D, root: Object3D, head: Point, out: SceneNodes): void {
  const materials: Material[] = n instanceof Mesh ? [n.material as Material | Material[]].flat() : [];
  for (const m of materials) if (glowOf(m)) out.glowing.push(m);
  const part: unknown = n instanceof Mesh && !Array.isArray(n.material) ? materials[0]?.userData.cartPart : undefined;
  if (n instanceof Mesh && (part === 'body' || part === 'detail')) {
    const geometry = n.geometry as BufferGeometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const at = n.localToWorld((geometry.boundingSphere?.center ?? new Vector3()).clone());
    out.carts.push({ mesh: n as Mesh, part, x: at.x, z: at.z });
  }
  if (n.name === 'prop:street_lamp') {
    const at = n.localToWorld(new Vector3(head.x, head.y, head.z));
    out.lamps.push({ x: at.x, y: at.y, z: at.z });
  }
  if (n.name === 'flowers') out.flowers.push(n);
  else if (n.name === 'reeds') out.reeds.push(n);
  else if (n.name === 'decor-rocks' && n instanceof InstancedMesh) out.rocks.push(n as InstancedMesh);
  else if (n.name.startsWith('prop:') && (n.parent === root || (n.parent !== null && isChunk(n.parent)))) out.props.push(n);
  else if (n instanceof Mesh && n.userData.owners) out.owned.push(n as Mesh);
  if (n.name === FLOAT) out.floats.push(n);
  if (n.name !== EXIT_MARK) return;
  const at = n.getWorldPosition(new Vector3());
  out.exits.push({ node: n, x: at.x, z: at.z });
}

function append(out: SceneNodes, add: SceneNodes): void {
  for (const key of Object.keys(out) as (keyof SceneNodes)[]) (out[key] as unknown[]).push(...add[key]);
}

export class NodeIndex {
  private readonly chunks = new WeakMap<Object3D, SceneNodes>();
  private readonly head: Point;
  private scans = 0;

  constructor(head: Point) {
    this.head = head;
  }

  get scanned(): number {
    return this.scans;
  }

  collect(root: Object3D | null): SceneNodes {
    const out = empty();
    if (root) this.walk(root, root, out);
    return out;
  }

  private walk(node: Object3D, root: Object3D, out: SceneNodes): void {
    if (node !== root && isChunk(node)) {
      append(out, this.chunk(node, root));
      return;
    }
    visit(node, root, this.head, out);
    for (const child of node.children) this.walk(child, root, out);
  }

  private chunk(node: Object3D, root: Object3D): SceneNodes {
    const known = this.chunks.get(node);
    if (known) return known;
    const found = empty();
    node.traverse((n) => {
      visit(n, root, this.head, found);
    });
    this.chunks.set(node, found);
    this.scans++;
    return found;
  }
}
