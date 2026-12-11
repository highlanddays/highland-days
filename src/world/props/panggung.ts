import { DoubleSide, Group, Mesh, Shape, ShapeGeometry, Vector3, type Material } from 'three';
import { JULANG, darker, doorUnit, roofCap, windowUnit } from './buildings';
import { PANGGUNG } from '../../config/world';
import { DEFAULT_PANGGUNG, floorTop, panggungDepth, postSpots, stairFootprint, stairSteps, type PanggungSpec } from './panggung-plan';
import { box, color, textured, texturedBox } from './kit';
import { TEX } from './textures';

function kolong(g: Group, w: number, d: number): void {
  const { umpak, post, beam, kolong: under } = PANGGUNG;
  const stone = textured(TEX.stone(), 0.6, 0.6, PANGGUNG.stone);
  const wood = color(PANGGUNG.beamWood);
  const D = panggungDepth(d);
  for (const [x, z] of postSpots(w, d)) {
    const base = box(umpak.w, umpak.h, umpak.w, stone, x, umpak.h / 2 - umpak.embed, z);
    base.name = 'umpak';
    const leg = box(post, under - umpak.h + umpak.embed * 2, post, wood, x, (under + umpak.h - umpak.embed * 2) / 2, z);
    leg.name = 'tiang';
    g.add(base, leg);
  }
  const zs = [...new Set(postSpots(w, d).map(([, z]) => z))];
  for (const z of zs) g.add(box(w - 0.02, beam, beam - 0.02, wood, 0, under - beam / 2 + 0.01, z));
  for (const x of [-w / 2 + post, w / 2 - post]) g.add(box(beam - 0.03, beam - 0.03, D - 0.06, wood, x, under - beam - 0.02, 0));
}

function stair(g: Group, spec: PanggungSpec): void {
  const s = PANGGUNG.stair;
  const n = stairSteps();
  const top = floorTop();
  const wood = color(PANGGUNG.wood);
  const tread = textured(TEX.planks(), 0.5, 0.5, PANGGUNG.plank);
  const f = stairFootprint(spec);
  const along = spec.stair === 'depan';
  const out = along ? 1 : spec.mirror ? -1 : 1;
  const length = n * s.run;
  const start = along ? f.z - length / 2 : f.x - (out * length) / 2;
  const slope = Math.hypot(length, top);
  const tilt = Math.atan2(top, length);
  for (const edge of [-1, 1]) {
    const lateral = edge * (s.w / 2 - s.stringer / 2);
    const mid = start + (out * length) / 2;
    const rail = box(along ? s.stringer : slope, 0.16, along ? slope : s.stringer, wood);
    rail.position.set(along ? f.x + lateral : mid, top / 2, along ? mid : f.z + lateral);
    if (along) rail.rotation.x = tilt;
    else rail.rotation.z = -out * tilt;
    rail.name = 'ibu-tangga';
    g.add(rail);
  }
  for (let i = 1; i < n; i++) {
    const y = top - i * s.rise;
    const at = start + out * (i * s.run - s.run / 2);
    const step = along
      ? box(s.w - s.stringer * 2 - 0.01, s.tread, s.run - 0.02, tread, f.x, y - s.tread / 2, at)
      : box(s.run - 0.02, s.tread, s.w - s.stringer * 2 - 0.01, tread, at, y - s.tread / 2, f.z);
    step.name = 'anak-tangga';
    g.add(step);
  }
  const foot = along
    ? box(s.w + 0.1, 0.12, 0.34, textured(TEX.stone(), 0.6, 0.6, PANGGUNG.stone), f.x, 0.03, start + out * (length + 0.1))
    : box(0.34, 0.12, s.w + 0.1, textured(TEX.stone(), 0.6, 0.6, PANGGUNG.stone), start + out * (length + 0.1), 0.03, f.z);
  foot.name = 'batu-tangga';
  g.add(foot);
}

function railing(g: Group, spec: PanggungSpec, zf: number): void {
  const { rail, tepas, post } = PANGGUNG;
  const wood = color(PANGGUNG.wood);
  const y0 = floorTop();
  const D = panggungDepth(spec.d);
  const f = stairFootprint(spec);
  const opening = (x0: number, x1: number, z0: number, z1: number): [number, number][] => {
    const half = PANGGUNG.stair.w / 2 + 0.05;
    if (spec.stair === 'depan' && z0 === z1 && z0 > zf)
      return [
        [x0, f.x - half],
        [f.x + half, x1],
      ];
    if (spec.stair === 'samping' && x0 === x1 && Math.sign(x0) === Math.sign(f.x))
      return [
        [z0, f.z - half],
        [f.z + half, z1],
      ];
    return [[x0 === x1 ? z0 : x0, x0 === x1 ? z1 : x1]];
  };
  const edge = D / 2 - post / 2 - 0.03;
  const runs: [number, number, number, number][] = [
    [-spec.w / 2 + post, spec.w / 2 - post, edge, edge],
    [-spec.w / 2 + post / 2, -spec.w / 2 + post / 2, zf + 0.05, edge - post / 2],
    [spec.w / 2 - post / 2, spec.w / 2 - post / 2, zf + 0.05, edge - post / 2],
  ];
  for (const [x0, x1, z0, z1] of runs)
    for (const [a, b] of opening(x0, x1, z0, z1)) {
      const len = b - a;
      if (len < 0.2) continue;
      const mid = (a + b) / 2;
      const alongX = z0 === z1;
      const bar = alongX
        ? box(len, rail.bar, rail.bar, wood, mid, y0 + rail.h, z0)
        : box(rail.bar, rail.bar, len, wood, x0, y0 + rail.h, mid);
      bar.name = 'pagar-tepas';
      g.add(bar);
      for (let t = a + rail.gap / 2; t < b; t += rail.gap)
        g.add(
          alongX
            ? box(rail.slat, rail.h - rail.bar, rail.slat, wood, t, y0 + (rail.h - rail.bar) / 2, z0)
            : box(rail.slat, rail.h - rail.bar, rail.slat, wood, x0, y0 + (rail.h - rail.bar) / 2, t),
        );
    }
  for (const x of [-spec.w / 2 + post / 2, spec.w / 2 - post / 2])
    g.add(box(post, PANGGUNG.wall + 0.04, post, wood, x, y0 + PANGGUNG.wall / 2, edge));
  g.add(box(spec.w + 0.06, 0.16, 0.16, color(PANGGUNG.beamWood), 0, y0 + PANGGUNG.wall - 0.08, edge));
  g.add(
    texturedBox(
      spec.w + 0.08,
      PANGGUNG.floor,
      tepas + 0.03,
      TEX.planks(),
      0.9,
      0,
      PANGGUNG.kolong + PANGGUNG.floor / 2,
      zf + (tepas - 0.03) / 2,
      PANGGUNG.plank,
    ),
  );
}

function body(g: Group, spec: PanggungSpec, zf: number): void {
  const { wall, post } = PANGGUNG;
  const y0 = floorTop();
  const zb = -panggungDepth(spec.d) / 2;
  const bilik = textured(TEX.bamboo(), spec.w * 0.9, wall * 0.9, spec.bilik);
  const walls = box(spec.w, wall + 0.02, spec.d, [bilik, bilik, bilik, bilik, bilik, bilik], 0, y0 + wall / 2 - 0.01, (zf + zb) / 2);
  walls.name = 'bilik';
  g.add(walls);
  g.add(
    texturedBox(
      spec.w + 0.08,
      PANGGUNG.floor,
      spec.d + 0.01,
      TEX.planks(),
      0.9,
      0,
      PANGGUNG.kolong + PANGGUNG.floor / 2,
      zb - 0.04 + (spec.d + 0.01) / 2,
      PANGGUNG.plank,
    ),
  );
  const wood = color(PANGGUNG.wood);
  for (const x of [-spec.w / 2, spec.w / 2])
    for (const z of [zf, zb]) g.add(box(post - 0.02, wall + 0.035, post - 0.02, wood, x, y0 + (wall - 0.005) / 2, z));
  for (const z of [zf, zb]) g.add(box(spec.w + 0.04, 0.1, 0.1, color(PANGGUNG.beamWood), 0, y0 + wall - 0.03, z));
  const side = spec.mirror ? -1 : 1;
  const doorX = side * Math.min(spec.w / 2 - 0.9, 0.7);
  const door = doorUnit(PANGGUNG.wood, PANGGUNG.beamWood);
  door.position.set(doorX, y0, zf);
  g.add(door);
  const look = { trim: PANGGUNG.beamWood, bars: false, shutters: '', window: 'krepyak' as const, doorColor: PANGGUNG.wood };
  const front = windowUnit(look);
  front.position.set(doorX - side * Math.min(1.7, spec.w / 2 - 0.2), y0 + 1.35, zf + 0.05);
  g.add(front);
  for (const s of [-1, 1]) {
    const win = windowUnit(look);
    win.position.set(s * (spec.w / 2 + 0.05), y0 + 1.35, (zf + zb) / 2);
    win.rotation.y = s * (Math.PI / 2);
    g.add(win);
  }
}

function gable(span: number, rise: number, material: Material, x: number, y: number): Mesh {
  const s = new Shape();
  s.moveTo(-span / 2, 0);
  s.lineTo(span / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  const end = new Mesh(new ShapeGeometry(s), material);
  end.position.set(x, y, 0);
  end.rotation.y = Math.PI / 2;
  end.name = 'tutup-hateup';
  return end;
}

function roof(g: Group, spec: PanggungSpec): void {
  const { over, pitch, wall } = PANGGUNG;
  const D = panggungDepth(spec.d);
  const W = spec.w + over * 2;
  const half = D / 2 + over;
  const rise = half * pitch;
  const top = floorTop() + wall;
  const ijuk = spec.roof === 'ijuk';
  const tex = ijuk ? TEX.ijuk() : TEX.roofTiles();
  const tint = ijuk ? undefined : PANGGUNG.tile;
  const thick = PANGGUNG.thick[spec.roof];
  const slope = Math.hypot(half, rise);
  const angle = Math.atan2(rise, half);
  for (const sign of [1, -1]) {
    const slab = texturedBox(W, thick, slope, tex, 0.6, 0, top + rise / 2 + thick / 2, (sign * half) / 2, tint);
    slab.rotation.x = sign * angle;
    slab.name = 'hateup';
    g.add(slab);
  }
  const flare = angle * JULANG.flare;
  const { wing } = JULANG;
  for (const sign of [1, -1]) {
    const slab = texturedBox(
      W,
      thick * 0.85,
      wing,
      tex,
      0.6,
      0,
      top - (wing / 2) * Math.sin(flare) + thick / 2,
      sign * (half + (wing / 2) * Math.cos(flare) - 0.06),
      tint,
    );
    slab.rotation.x = sign * flare;
    slab.name = 'julang-ngapak';
    g.add(slab);
  }
  const peak = top + rise + thick + 0.02;
  if (ijuk) g.add(box(W + 0.06, 0.22, 0.34, color('#1a1714'), 0, peak - 0.04, 0));
  else g.add(roofCap(new Vector3(-W / 2 - 0.03, peak, 0), new Vector3(W / 2 + 0.03, peak, 0), darker(PANGGUNG.tile, 0.85)));
  const wood = color(PANGGUNG.wood);
  for (const x of [-W / 2 - 0.05, W / 2 + 0.05])
    for (const lean of [-1, 1]) {
      const blade = box(0.08, JULANG.scissors, 0.1, wood, x, peak + JULANG.scissors * 0.2, lean * 0.13);
      blade.rotation.x = lean * JULANG.tilt;
      blade.name = 'capit-gunting';
      g.add(blade);
    }
  const endMat = textured(TEX.bamboo(), D * 0.8, rise * 0.8, spec.bilik, DoubleSide);
  for (const x of [-spec.w / 2, spec.w / 2]) g.add(gable(D, rise * (D / 2 / half), endMat, x, top));
}

export function rumahPanggung(input: Partial<PanggungSpec> = {}): Group {
  const spec = { ...DEFAULT_PANGGUNG, ...input };
  const g = new Group();
  const zf = panggungDepth(spec.d) / 2 - PANGGUNG.tepas;
  kolong(g, spec.w, spec.d);
  body(g, spec, zf);
  railing(g, spec, zf);
  stair(g, spec);
  roof(g, spec);
  return g;
}
