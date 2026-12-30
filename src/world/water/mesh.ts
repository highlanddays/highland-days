import {
  CircleGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  type Texture,
} from 'three';
import { SPRING, WATERFALL } from '../../config/world';
import type { AreaData } from '../map/logic';
import { TEX, repeated } from '../props/textures';
import { foamPuffs, ringPhase, waterfallsOf, type Waterfall } from './logic';
import { springsOf, type Spring } from './spring';

interface Live {
  maps: Texture[];
  puffs: InstancedMesh | null;
  puffY: number;
  rings: { mesh: Mesh; material: MeshBasicMaterial }[];
  foam: Texture;
}

const puffGeometry = new IcosahedronGeometry(WATERFALL.puffSize, 0);
const PUFF = new Matrix4();
const AT = new Vector3();
const SIZE = new Vector3();
const STILL = new Quaternion();
const ringGeometry = new RingGeometry(0.55, 0.7, 20);

const curtainColor = (w: Waterfall, springs: readonly Spring[]): string => {
  const from = springs.find((s) => Math.hypot((w.from.x + w.to.x) / 2 - s.x, (w.from.z + w.to.z) / 2 - s.z) < s.radius + SPRING.reach);
  return from ? SPRING.water[from.type].fall : WATERFALL.colors.curtain;
};

function curtain(w: Waterfall, width: number, live: Live, color: string): Group {
  const g = new Group();
  const height = w.top - w.bottom;
  const fallMap = repeated(TEX.fall(), width, height);
  const lipMap = repeated(TEX.fall(), width, WATERFALL.lip);
  live.maps.push(fallMap, lipMap);
  const material = (map: Texture) =>
    new MeshLambertMaterial({
      map,
      color,
      transparent: true,
      opacity: WATERFALL.opacity,
      side: DoubleSide,
      depthWrite: false,
    });
  const fall = new Mesh(new PlaneGeometry(width, height), material(fallMap));
  fall.position.set(0, w.bottom + height / 2, WATERFALL.out + WATERFALL.lip * 0.35);
  const lip = new Mesh(new PlaneGeometry(width, WATERFALL.lip), material(lipMap));
  lip.rotation.x = -Math.PI / 3.2;
  lip.position.set(0, w.top - 0.02, WATERFALL.lip * 0.15);
  fall.renderOrder = lip.renderOrder = 3;
  g.add(fall, lip);
  return g;
}

function base(w: Waterfall, width: number, live: Live): Group {
  const g = new Group();
  const y = w.bottom + 0.02;
  const foam = repeated(TEX.foam(), width, WATERFALL.foamRadius * 2);
  live.foam = foam;
  const sheet = new Mesh(
    new PlaneGeometry(width + 0.4, WATERFALL.foamRadius * 1.6),
    new MeshBasicMaterial({ map: foam, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(0, y, WATERFALL.foamRadius * 0.7);
  sheet.renderOrder = 2;
  const mist = new Mesh(
    new CircleGeometry(WATERFALL.foamRadius * 1.1, 16),
    new MeshBasicMaterial({ color: WATERFALL.colors.mist, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  mist.position.set(0, y + 0.35, WATERFALL.foamRadius * 0.4);
  mist.renderOrder = 4;
  g.add(sheet, mist);
  const puffMaterial = new MeshLambertMaterial({ color: WATERFALL.colors.foam, flatShading: true });
  const puffs = new InstancedMesh(puffGeometry, puffMaterial, WATERFALL.puffs);
  puffs.name = SPRAY;
  puffs.frustumCulled = false;
  live.puffs = puffs;
  live.puffY = y;
  g.add(puffs);
  for (let i = 0; i < WATERFALL.rings; i++) {
    const material = new MeshBasicMaterial({ color: WATERFALL.colors.foam, transparent: true, depthWrite: false, side: DoubleSide });
    const mesh = new Mesh(ringGeometry, material);
    mesh.name = SPRAY;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y + 0.01, WATERFALL.foamRadius * 0.6);
    mesh.renderOrder = 2;
    live.rings.push({ mesh, material });
    g.add(mesh);
  }
  return g;
}

export const SPRAY = 'waterfall-spray';

export class WaterfallView {
  readonly object = new Group();
  private live: Live[] = [];
  private built: string | null = null;

  build(area: AreaData): boolean {
    const falls = waterfallsOf(area);
    const springs = springsOf(area);
    const id = `${area.id}|${JSON.stringify(falls)}|${JSON.stringify(springs)}`;
    if (id === this.built) return false;
    this.built = id;
    this.object.clear();
    this.live = [];
    this.object.name = 'waterfalls';
    for (const w of falls) {
      const width = Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z);
      const live: Live = { maps: [], puffs: null, puffY: 0, rings: [], foam: TEX.foam() };
      const g = new Group();
      g.name = 'waterfall';
      g.add(curtain(w, width, live, curtainColor(w, springs)), base(w, width, live));
      g.position.set((w.from.x + w.to.x) / 2, 0, (w.from.z + w.to.z) / 2);
      g.rotation.y = Math.atan2(w.normal.x, w.normal.z);
      this.object.add(g);
      this.live.push(live);
    }
    this.update(0);
    return true;
  }

  count(): number {
    return this.live.length;
  }

  update(time: number): void {
    for (const l of this.live) {
      for (const m of l.maps) m.offset.y = time * WATERFALL.flow;
      l.foam.offset.set(Math.sin(time * 0.7) * 0.1, -time * 0.25);
      const puffs = l.puffs;
      if (puffs) {
        foamPuffs(puffs.count, time, WATERFALL.foamRadius).forEach((p, i) => {
          puffs.setMatrixAt(i, PUFF.compose(AT.set(p.x, l.puffY, p.z * 0.9 + 0.15), STILL, SIZE.setScalar(p.s)));
        });
        puffs.instanceMatrix.needsUpdate = true;
      }
      l.rings.forEach((r, i) => {
        const k = ringPhase(i, l.rings.length, time, WATERFALL.ringLife);
        r.mesh.scale.setScalar(0.6 + k * 1.4);
        r.material.opacity = 0.7 * (1 - k);
      });
    }
  }
}
