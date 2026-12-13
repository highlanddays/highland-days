import { Group } from 'three';
import { HOUSE, KOS, KOS_RUMAH, STOREY } from '../../config/world';
import { asset, assetReady, fit } from './assets';
import { building, doorUnit } from './buildings';
import { carport, yard } from './house';
import { box, color, metal } from './kit';
import { decal, kosBoard, placeItem } from './kos-life';
import { DEFAULT_RUMAH_KOS, rumahKosPlan, rumahKosShape, type RumahKosSpec } from './kos-rumah-plan';

function sideDoor(g: Group, x: number, z: number, side: number, doorColor: string): void {
  const door = doorUnit(doorColor, KOS.trim);
  door.position.set(x, STOREY.base, z);
  door.rotation.y = side * (Math.PI / 2);
  door.name = 'pintu-samping';
  const hood = box(0.6, 0.07, 1.3, color(KOS.trim), x + side * 0.3, STOREY.base + 2.32, z);
  hood.name = 'kanopi-pintu';
  const { plinth, depth } = KOS_RUMAH.step;
  const step = box(depth, STOREY.base / 2, 1.1, color(KOS.concrete), x + side * (plinth + depth / 2), STOREY.base / 4, z);
  step.name = 'undakan-samping';
  g.add(door, hood, step);
}

function slidingGate(g: Group, line: number, dir: number): void {
  const { gate, besi } = HOUSE.yard;
  const iron = metal(KOS.iron, 0.5, 0.6);
  const leaf = new Group();
  leaf.name = 'gerbang-geser';
  const { rail, slide } = KOS_RUMAH.gate;
  const h = besi - 0.08;
  const foot = rail + 0.025;
  leaf.add(box(gate, 0.05, 0.05, iron, 0, h, 0), box(gate, 0.05, 0.05, iron, 0, foot, 0));
  for (let i = 0; i <= 10; i++) leaf.add(box(0.025, h - foot, 0.025, iron, -gate / 2 + (gate * i) / 10, foot + (h - foot) / 2, 0));
  leaf.position.set(dir * gate * slide, 0, line - 0.12);
  const length = gate * (slide + 1);
  const track = box(length, rail, 0.07, iron, (dir * gate * slide) / 2, rail / 2, line - 0.12);
  track.name = 'rel-gerbang';
  g.add(leaf, track);
}

function tower(g: Group, x: number, z: number, h: number): void {
  if (!assetReady(KOS_RUMAH.tower.file)) return;
  const model = fit(asset(KOS_RUMAH.tower.file), h);
  model.position.set(x, 0, z);
  model.name = 'menara-toren';
  g.add(model);
}

export function rumahKos(input: Partial<RumahKosSpec> = {}): Group {
  const spec = { ...DEFAULT_RUMAH_KOS, ...input };
  const s = rumahKosShape(spec);
  const g = new Group();
  g.name = 'kos_rumah';
  g.add(
    building({
      w: s.w,
      d: s.d,
      floors: s.floors,
      wall: 'plaster',
      wallColor: spec.wall,
      roof: spec.roof,
      roofColor: spec.roofColor,
      trim: KOS.trim,
      doorColor: spec.door,
      windows: KOS_RUMAH.roomsPerFloor,
      plan: 'box',
      mirror: spec.mirror,
      front: 'balkon',
      window: spec.window,
      bars: true,
    }),
  );
  g.add(yard('besi', s.w, s.d, 0, spec.wall, KOS.trim, KOS_RUMAH.yard));
  const shade = carport(s.carport * (s.w / 2 - HOUSE.carport.w / 2), s.front, KOS_RUMAH.yard);
  shade.name = 'carport-kos';
  g.add(shade);
  slidingGate(g, s.line, -s.carport);
  sideDoor(g, s.side * (s.w / 2), s.sideDoor, s.side, spec.door);
  tower(g, s.tower.x, s.tower.z, s.tower.h);
  for (const slot of rumahKosPlan(spec)) {
    const item = placeItem(slot);
    if (item) g.add(item);
  }
  if (spec.sign !== '') {
    const board = kosBoard(spec.sign);
    board.position.set(
      -s.carport * (HOUSE.yard.gate / 2 + KOS.sign.w / 2 + 0.35),
      HOUSE.yard.besi - KOS.sign.h / 2 - KOS_RUMAH.sign.y,
      s.line + 0.12,
    );
    g.add(board);
  }
  for (const dir of [-1, 1])
    g.add(decal('splash', s.d, KOS.grime.base, dir * (s.w / 2 + 0.006), STOREY.base + KOS.grime.base / 2, 0, (dir * Math.PI) / 2));
  return g;
}
