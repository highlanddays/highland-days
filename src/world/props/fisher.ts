import { Group, Vector3, type Object3D } from 'three';
import { FISHER_STALL } from '../../config/world';
import { asset, assetReady, bounds, fit, sizeOf } from './assets';
import { shopSign } from './signs';
import { seeded } from './variety';

const GOODS = 'dagangan';

function rest(object: Object3D, length: number, lie = false): Group {
  const turn = new Group().add(object);
  if (lie) {
    const s = sizeOf(object);
    if (s.y > Math.min(s.x, s.z)) {
      if (s.z >= s.x) object.rotation.z = Math.PI / 2;
      else object.rotation.x = Math.PI / 2;
    }
  }
  const s = sizeOf(turn);
  if (s.z > s.x) turn.rotation.y = Math.PI / 2;
  const holder = new Group().add(turn);
  const box = bounds(holder);
  const c = box.getCenter(new Vector3());
  turn.position.set(-c.x, -box.min.y, -c.z);
  fit(holder, length, 'xz');
  return holder;
}

function crate(kind: keyof typeof FISHER_STALL.fish, x: number, rand: () => number): Group {
  const { box, fish, display } = FISHER_STALL;
  const g = new Group();
  g.name = `kotak-ikan-${kind}`;
  const stand = rest(asset(display.crate.file), display.crate.length);
  const lift = sizeOf(stand).y;
  const foam = rest(asset(box.file), box.length);
  foam.position.y = lift;
  g.add(stand, foam);
  const inside = sizeOf(foam);
  const { file, length, count } = fish[kind];
  for (let i = 0; i < count; i++) {
    const one = rest(asset(file), length * (0.92 + rand() * 0.12), true);
    one.name = 'ikan';
    one.position.set((rand() - 0.5) * 0.05, lift + inside.y * 0.55 + i * 0.012, (i - (count - 1) / 2) * (inside.z / (count + 0.6)));
    one.rotation.y = (rand() - 0.5) * 0.2 + (i % 2 === 0 ? 0 : Math.PI);
    g.add(one);
  }
  g.position.set(x, 0, display.z);
  g.rotation.y = (rand() - 0.5) * 0.12;
  return g;
}

export function fisherStall(text: string, seed = 1): Group {
  const g = new Group();
  g.name = 'lapak-nelayan';
  const { file, width, display, gear, buoy, sign } = FISHER_STALL;
  const files = [
    file,
    FISHER_STALL.box.file,
    display.crate.file,
    gear.file,
    buoy.file,
    FISHER_STALL.fish.mackerel.file,
    FISHER_STALL.fish.bream.file,
  ];
  if (!files.every(assetReady)) return g;
  const rand = seeded(seed);
  g.add(fit(asset(file), width, 'xz'));
  const goods = new Group();
  goods.name = GOODS;
  const kinds = Object.keys(FISHER_STALL.fish) as (keyof typeof FISHER_STALL.fish)[];
  display.xs.forEach((x, i) => goods.add(crate(kinds[i % kinds.length] ?? 'mackerel', x, rand)));
  const set = rest(asset(gear.file), gear.length);
  set.name = 'alat-pancing';
  set.position.set(gear.at[0], 0, gear.at[1]);
  set.rotation.y = gear.yaw;
  const ring = fit(asset(buoy.file), buoy.size, 'y');
  ring.name = 'pelampung';
  ring.position.set(...buoy.at);
  goods.add(set, ring);
  g.add(goods);
  g.userData.goods = fisherGoods(goods);
  if (text) {
    const board = shopSign(text, 'painted', '#1f4e6b', sign.width);
    board.position.set(sign.x, sign.y, sign.z);
    g.add(board);
  }
  return g;
}

export function fisherGoods(root: Object3D): { boxes: number; fish: number; gear: number; buoys: number } {
  const count = { boxes: 0, fish: 0, gear: 0, buoys: 0 };
  root.traverse((n) => {
    if (n.name.startsWith('kotak-ikan-')) count.boxes++;
    else if (n.name === 'ikan') count.fish++;
    else if (n.name === 'alat-pancing') count.gear++;
    else if (n.name === 'pelampung') count.buoys++;
  });
  return count;
}
