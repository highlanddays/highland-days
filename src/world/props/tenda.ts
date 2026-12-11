import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import { NIGHT_GLOW } from '../../config/lighting';
import { SHOP_SIGNS, TENDA } from '../../config/world';
import { markGlow } from '../../render/glow';
import { darker, glass } from './buildings';
import { box, color, metal, textured } from './kit';
import { shopSign } from './signs';
import { DEFAULT_TENDA, tendaLayout, type TendaSpec } from './tenda-plan';
import { TEX, awning, repeated } from './textures';
import { lampPool } from './utility';
import { seeded } from './variety';

const UP = new Vector3(0, 1, 0);

function pipe(g: Group, m: Material, from: Vector3, to: Vector3, radius: number, name: string): void {
  const dir = to.clone().sub(from);
  const p = new Mesh(new CylinderGeometry(radius, radius, dir.length(), 8), m);
  p.quaternion.setFromUnitVectors(UP, dir.normalize());
  p.position.copy(from).add(to).multiplyScalar(0.5);
  p.name = name;
  g.add(p);
}

const roofY = (z: number): number => {
  const { d, front, back } = TENDA;
  return back + ((z + d / 2) / d) * (front - back);
};

function frame(g: Group, steel: Material): void {
  const { w, d, post } = TENDA;
  for (const z of [-d / 2, d / 2])
    for (const x of [-w / 2, 0, w / 2]) pipe(g, steel, new Vector3(x, 0, z), new Vector3(x, roofY(z), z), post, 'tiang-baja');
  for (const z of [-d / 2, d / 2]) pipe(g, steel, new Vector3(-w / 2, roofY(z), z), new Vector3(w / 2, roofY(z), z), post * 0.8, 'rangka');
  for (const x of [-w / 2, 0, w / 2])
    pipe(g, steel, new Vector3(x, roofY(-d / 2), -d / 2), new Vector3(x, roofY(d / 2), d / 2), post * 0.8, 'rangka');
}

function terpal(g: Group, spec: TendaSpec): void {
  const { w, d, over, valance, curtain, back } = TENDA;
  const tarp = textured(TEX.fabric(), w / 2, d / 2, spec.terpal);
  const z0 = -d / 2 - 0.1;
  const z1 = d / 2 + over;
  const run = z1 - z0;
  const rise = roofY(z1) - roofY(z0);
  const roof = box(w + over * 2, 0.02, Math.hypot(run, rise), tarp, 0, (roofY(z0) + roofY(z1)) / 2 + 0.045, (z0 + z1) / 2);
  roof.rotation.x = -Math.atan2(rise, run);
  roof.name = 'terpal';
  g.add(roof);
  const stripes = new MeshLambertMaterial({ map: repeated(awning(spec.terpal, TENDA.stripe), (w + over * 2) / 0.6, 1) });
  const edge = box(w + over * 2, valance, 0.012, stripes, 0, roofY(z1) + 0.035 - valance / 2, z1 + 0.01);
  edge.name = 'rumbai';
  g.add(edge);
  const wall = box(w, back - curtain, 0.016, tarp, 0, (back + curtain) / 2, -d / 2 - 0.05);
  wall.name = 'terpal-belakang';
  g.add(wall);
}

function cart(g: Group, at: { x: number; z: number }, rand: () => number): void {
  const { w, d, h, glass: tall, wheel, body } = TENDA.cart;
  const c = new Group();
  c.name = 'gerobak';
  c.position.set(at.x, 0, at.z);
  const paint = color(body);
  const base = wheel + 0.1;
  c.add(box(w, h - base, d, paint, 0, (h + base) / 2, 0));
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) {
    const tyre = new Mesh(new CylinderGeometry(wheel, wheel, 0.07, 14), color('#2f3236'));
    tyre.rotation.x = Math.PI / 2;
    tyre.position.set(x, wheel, d / 2 + 0.05);
    c.add(tyre);
  }
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) c.add(box(0.05, base + 0.02, 0.05, metal(TENDA.steel), x, base / 2 - 0.01, -d / 2 + 0.08));
  const trim = color('#f3ead6');
  const lid = h + tall;
  c.add(box(w - 0.04, 0.03, d - 0.04, trim, 0, lid + 0.015, 0));
  const shell = box(w - 0.1, tall - 0.02, d - 0.1, glass(), 0, h + tall / 2, 0);
  shell.name = 'etalase';
  c.add(shell);
  for (const x of [-w / 2 + 0.04, w / 2 - 0.04])
    for (const z of [-d / 2 + 0.04, d / 2 - 0.04]) c.add(box(0.035, tall, 0.035, trim, x, h + tall / 2, z));
  const foods = ['#8a5a2b', '#e8c25a', '#c9a35c', '#6b3f22', '#d9d2b0'];
  for (let i = 0; i < 4; i++) {
    const tray = box(
      0.26,
      0.05 + rand() * 0.06,
      0.2,
      color(foods[Math.floor(rand() * foods.length)] ?? '#8a5a2b'),
      -w / 2 + 0.3 + i * 0.3,
      h + 0.05,
      -0.05,
    );
    tray.name = 'lauk';
    c.add(tray);
  }
  const wok = new Mesh(new CylinderGeometry(0.22, 0.14, 0.08, 14), metal('#2a2b2d', 0.6, 0.5));
  wok.position.set(-w / 2 + 0.35, lid + 0.07, 0);
  wok.name = 'wajan';
  c.add(wok);
  g.add(c);
}

function seating(g: Group, spec: TendaSpec, rand: () => number): void {
  const { table, bench } = TENDA;
  const lay = tendaLayout(spec);
  const wood = textured(TEX.planks(), 1, 0.3, TENDA.wood);
  const legs = color(darker(TENDA.wood, 0.7));
  const top = box(table.l, table.top, table.w, wood, lay.table.x, table.h - table.top / 2, lay.table.z);
  top.name = 'meja-panjang';
  g.add(top);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      g.add(
        box(
          0.05,
          table.h - table.top,
          0.05,
          legs,
          lay.table.x + sx * (table.l / 2 - 0.12),
          (table.h - table.top) / 2,
          lay.table.z + sz * (table.w / 2 - 0.08),
        ),
      );
  for (const z of lay.benches) {
    const seat = box(bench.l, bench.top, bench.w, wood, lay.table.x, bench.h - bench.top / 2, z);
    seat.name = 'bangku-panjang';
    g.add(seat);
    for (const sx of [-1, 1])
      g.add(box(0.05, bench.h - bench.top, bench.w - 0.06, legs, lay.table.x + sx * (bench.l / 2 - 0.15), (bench.h - bench.top) / 2, z));
  }
  for (let i = 0; i < TENDA.tins; i++) {
    const x = lay.table.x + (i === 0 ? -1 : 1) * (table.l / 2 - 0.3) + (rand() - 0.5) * 0.1;
    const tin = box(0.24, 0.34, 0.24, metal('#d4d6d2', 0.35, 0.8), x, table.h + 0.17, lay.table.z);
    tin.name = 'kaleng-kerupuk';
    g.add(tin, box(0.26, 0.05, 0.26, color('#c0392b'), x, table.h + 0.365, lay.table.z));
  }
  for (const dx of [-0.3, 0.2]) {
    const plate = new Mesh(new CylinderGeometry(0.11, 0.09, 0.02, 14), color('#f4f1ea'));
    plate.position.set(lay.table.x + dx, table.h + 0.01, lay.table.z + (rand() - 0.5) * 0.2);
    g.add(plate);
  }
}

function bulb(g: Group): void {
  const { d } = TENDA;
  const lamp = new Mesh(
    new SphereGeometry(0.08, 12, 8),
    markGlow(new MeshStandardMaterial({ color: '#fff4d6', roughness: 0.4 }), NIGHT_GLOW.lamp),
  );
  const y = roofY(0) - 0.35;
  lamp.position.set(0, y, 0);
  lamp.name = 'bohlam';
  lamp.userData.shadow = false;
  const r = TENDA.glow;
  const pool = new Mesh(new PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).translate(0, NIGHT_GLOW.pool.lift, 0), lampPool());
  pool.name = 'cahaya-tenda';
  pool.userData.shadow = false;
  pool.renderOrder = 1;
  g.add(lamp, pool);
  pipe(g, color('#2a2b2d'), new Vector3(0, y + 0.06, 0), new Vector3(0, roofY(0) - 0.02, 0), 0.006, 'kabel');
  pipe(g, color('#2a2b2d'), new Vector3(0, roofY(-d / 2) - 0.03, -d / 2), new Vector3(0, roofY(0) - 0.02, 0), 0.006, 'kabel');
}

export function warungTenda(input: Partial<TendaSpec> = {}, text = ''): Group {
  const spec = { ...DEFAULT_TENDA, ...input };
  const rand = seeded(spec.seed);
  const g = new Group();
  g.name = 'warung-tenda';
  const steel = metal(TENDA.steel, 0.4, 0.85);
  frame(g, steel);
  terpal(g, spec);
  cart(g, tendaLayout(spec).cart, rand);
  seating(g, spec, rand);
  bulb(g);
  if (text) {
    const sign = shopSign(text, 'banner', darker(spec.terpal, 0.8), TENDA.w - 0.9);
    sign.position.set(0, TENDA.front - 0.06 - SHOP_SIGNS.banner.height / 2, TENDA.d / 2 + 0.05);
    g.add(sign);
  }
  return g;
}
