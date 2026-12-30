import type { Object3D } from 'three';
import {
  BOATS,
  CART,
  KOS,
  KOS_GANG,
  KOS_MINIMALIS,
  KOS_RUMAH,
  PANGGUNG,
  PROP_MODELS,
  RUKO,
  SHOP_SIGN_STYLES,
  SIGNS,
  type PropModel,
} from '../../config/world';
import { isI18nKey, t } from '../../content/i18n';
import type { Props } from '../map/logic';
import { DEFAULT_BUILDING, ROOFS, WALLS, building, type BuildingSpec } from './buildings';
import { posRonda, warung } from './bandung';
import { rumahPanggung } from './panggung';
import { DEFAULT_PANGGUNG } from './panggung-plan';
import { kos } from './kos';
import { DEFAULT_KOS } from './kos-plan';
import { rumahKos } from './kos-rumah';
import { DEFAULT_RUMAH_KOS } from './kos-rumah-plan';
import { kosMinimalis } from './kos-minimalis';
import { DEFAULT_KOS_MINIMALIS } from './kos-minimalis-plan';
import { kosGang } from './kos-gang';
import { DEFAULT_KOS_GANG } from './kos-gang-plan';
import { warungTenda } from './tenda';
import { DEFAULT_TENDA } from './tenda-plan';
import { FRONTS, GATES, PLANS, WINDOW_STYLES } from './variety';
import { farmhouse, stairs } from './models';
import { strawberryPlot } from './strawberry';
import { teaRow } from './hedge';
import { shapedSeed } from './rock-plan';
import { RAMP_DIRS } from '../map/logic';
import { bamboo, banana, bush, pine, pot, rock, tree } from './nature';
import { FENCE_STYLES, fence } from './fences';
import { powerLine, powerPole, streetLamp } from './utility';
import { exitDoor, furnish, partition, room, wallFrame, wallWindow } from './furniture';
import { hangingSign, haystack, noticeBoard, parkBench } from './street-models';
import { gerobak } from './cart';
import { boat } from './boat';
import { fisherStall } from './fisher';
import { streetSign } from './signs';
import { minimarket, ruko } from './commerce';

type Value = Props[string] | undefined;

const num = (value: Value, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const tintOf = (value: Value) => (typeof value === 'string' && value !== '' ? value : undefined);
const str = (value: Value, fallback: string) => (typeof value === 'string' && value !== '' ? value : fallback);
const oneOf = <T extends string>(options: readonly T[], value: Value, fallback: T): T => options.find((o) => o === value) ?? fallback;
export const TEXT_PROPS = ['sign', 'label', 'text'] as const;
const text = (value: Value) => (isI18nKey(value) ? t(value) : '');

function buildingSpec(p: Props): Partial<BuildingSpec> {
  const d = DEFAULT_BUILDING;
  return {
    w: num(p.w, d.w),
    d: num(p.d, d.d),
    floors: num(p.floors, d.floors),
    wall: oneOf(WALLS, p.wall, d.wall),
    wallColor: str(p.wallColor, d.wallColor),
    roof: oneOf(ROOFS, p.roof, d.roof),
    roofColor: str(p.roofColor, d.roofColor),
    zinc: p.zinc === true,
    trim: str(p.trim, d.trim),
    doorColor: str(p.doorColor, d.doorColor),
    doorX: num(p.doorX, d.doorX),
    windows: num(p.windows, d.windows),
    shutters: str(p.shutters, ''),
    awning: str(p.awning, ''),
    sign: text(p.sign),
    signColor: str(p.signColor, d.signColor),
    signStyle: oneOf(SHOP_SIGN_STYLES, p.signStyle, d.signStyle),
    porch: p.porch === true,
    bars: p.bars === true,
    ac: p.ac === true,
    plan: oneOf(PLANS, p.plan, d.plan),
    mirror: p.mirror === true,
    front: oneOf(FRONTS, p.front, d.front),
    gate: oneOf(GATES, p.gate, d.gate),
    window: oneOf(WINDOW_STYLES, p.window, d.window),
    canopy: p.canopy === true,
  };
}

export const PROP_FACTORIES: Record<PropModel, (props: Props, seed: number) => Object3D> = {
  farmhouse: () => farmhouse(),
  building: (p) => building(buildingSpec(p)),
  tree: (p, seed) => tree(num(p.scale, 1), seed),
  pine: (p, seed) => pine(num(p.scale, 1), seed),
  bamboo: (p, seed) => bamboo(num(p.scale, 1), seed),
  banana: (p, seed) => banana(num(p.scale, 1), seed),
  bush: (p, seed) => bush(num(p.scale, 1), str(p.flowers, ''), seed),
  rock: (p, seed) => rock(num(p.scale, 1), shapedSeed(seed, p.shape)),
  fence: (p) => fence(num(p.length, 1), oneOf(FENCE_STYLES, p.style, 'wood')),
  stairs: (p) => stairs(num(p.w, 2), num(p.d, 2), oneOf(RAMP_DIRS, p.dir, 'n'), num(p.rise, 1)),
  strawberry_plot: (p) => strawberryPlot(num(p.cols, 4), num(p.rows, 3)),
  tea_row: (p, seed) => teaRow(num(p.length, 6), seed),
  haystack: (_p, seed) => haystack(seed),
  boat: (p, seed) => boat(oneOf(BOATS.styles, p.style, 'fishing'), seed),
  fisher_stall: (p, seed) => fisherStall(text(p.label), num(p.seed, seed)),
  pot: (p, seed) => pot(str(p.flower, '#e04a5a'), seed),
  bench: () => parkBench(),
  street_lamp: () => streetLamp(),
  power_pole: () => powerPole(),
  power_line: (p) => powerLine(num(p.length, 6)),
  food_cart: (p) => gerobak(text(p.label), str(p.color, CART.menu.ink)),
  bulletin_board: (p) => noticeBoard(text(p.label)),
  pos_ronda: () => posRonda(),
  warung: (p) => warung(text(p.label)),
  sign: (p) => (oneOf(SIGNS.styles, p.style, 'place') === 'street' ? streetSign(text(p.text)) : hangingSign(text(p.text))),
  room: (p) =>
    room(num(p.w, 6), num(p.d, 5), str(p.wallColor, '#f1e3c4'), str(p.trim, '#8a5a36'), { x: num(p.doorX, 0), w: num(p.doorW, 1.2) }),
  exit_door: () => exitDoor(),
  partition: (p) => partition(num(p.length, 3), str(p.wallColor, '#f1e3c4'), str(p.trim, '#8a5a36')),
  wall_window: (p) => wallWindow(str(p.curtain, '#e8b4bc')),
  wall_frame: (p) => wallFrame(str(p.color, '#e8b4bc')),
  bed: (p) => furnish('bed', tintOf(p.color)),
  wardrobe: (p) => furnish('wardrobe', tintOf(p.color)),
  desk: () => furnish('desk'),
  chair: (p) => furnish('chair', tintOf(p.color)),
  sofa: (p) => furnish('sofa', tintOf(p.color)),
  tv: () => furnish('tv'),
  coffee_table: () => furnish('coffee_table'),
  rug: (p) => furnish('rug', tintOf(p.color), [num(p.w, 2), num(p.d, 1.5)]),
  bookshelf: () => furnish('bookshelf'),
  kitchen: () => furnish('kitchen'),
  fridge: () => furnish('fridge'),
  dining_table: () => furnish('dining_table'),
  vanity: (p) => furnish('vanity', tintOf(p.color)),
  rumah_panggung: (p) =>
    rumahPanggung({
      w: num(p.w, DEFAULT_PANGGUNG.w),
      d: num(p.d, DEFAULT_PANGGUNG.d),
      roof: oneOf(PANGGUNG.roofs, p.roof, DEFAULT_PANGGUNG.roof),
      stair: oneOf(PANGGUNG.stairs, p.stair, DEFAULT_PANGGUNG.stair),
      bilik: str(p.bilik, DEFAULT_PANGGUNG.bilik),
      mirror: p.mirror === true,
    }),
  kos: (p, seed) =>
    kos({
      rooms: num(p.rooms, DEFAULT_KOS.rooms),
      floors: num(p.floors, DEFAULT_KOS.floors),
      roof: oneOf(KOS.roofs, p.roof, DEFAULT_KOS.roof),
      wall: str(p.wall, DEFAULT_KOS.wall),
      door: str(p.door, DEFAULT_KOS.door),
      mirror: p.mirror === true,
      seed: num(p.seed, seed),
      sign: text(p.sign),
    }),
  kos_rumah: (p, seed) =>
    rumahKos({
      w: num(p.w, DEFAULT_RUMAH_KOS.w),
      d: num(p.d, DEFAULT_RUMAH_KOS.d),
      floors: num(p.floors, DEFAULT_RUMAH_KOS.floors),
      roof: oneOf(KOS_RUMAH.roofs, p.roof, DEFAULT_RUMAH_KOS.roof),
      wall: str(p.wall, DEFAULT_RUMAH_KOS.wall),
      roofColor: str(p.roofColor, DEFAULT_RUMAH_KOS.roofColor),
      door: str(p.door, DEFAULT_RUMAH_KOS.door),
      window: oneOf(KOS_RUMAH.windows, p.window, DEFAULT_RUMAH_KOS.window),
      mirror: p.mirror === true,
      seed: num(p.seed, seed),
      sign: text(p.sign),
    }),
  kos_minimalis: (p, seed) =>
    kosMinimalis({
      w: num(p.w, DEFAULT_KOS_MINIMALIS.w),
      d: num(p.d, DEFAULT_KOS_MINIMALIS.d),
      floors: num(p.floors, DEFAULT_KOS_MINIMALIS.floors),
      wall: str(p.wall, DEFAULT_KOS_MINIMALIS.wall),
      frame: str(p.frame, DEFAULT_KOS_MINIMALIS.frame),
      wood: str(p.wood, DEFAULT_KOS_MINIMALIS.wood),
      cladding: oneOf(KOS_MINIMALIS.claddings, p.cladding, DEFAULT_KOS_MINIMALIS.cladding),
      mirror: p.mirror === true,
      seed: num(p.seed, seed),
      sign: text(p.sign),
    }),
  kos_gang: (p, seed) =>
    kosGang({
      d: num(p.d, DEFAULT_KOS_GANG.d),
      rooms: num(p.rooms, DEFAULT_KOS_GANG.rooms),
      roof: oneOf(KOS_GANG.house.roofs, p.roof, DEFAULT_KOS_GANG.roof),
      cover: oneOf(KOS_GANG.covers, p.cover, DEFAULT_KOS_GANG.cover),
      wall: str(p.wall, DEFAULT_KOS_GANG.wall),
      roofColor: str(p.roofColor, DEFAULT_KOS_GANG.roofColor),
      door: str(p.door, DEFAULT_KOS_GANG.door),
      mirror: p.mirror === true,
      seed: num(p.seed, seed),
      sign: text(p.sign),
    }),
  warung_tenda: (p, seed) =>
    warungTenda(
      {
        terpal: str(p.terpal, DEFAULT_TENDA.terpal),
        mirror: p.mirror === true,
        seed: num(p.seed, seed),
      },
      text(p.label),
    ),
  ruko: (p, seed) =>
    ruko({
      units: num(p.units, 3),
      floors: num(p.floors, 2),
      d: num(p.d, RUKO.d),
      signs: str(p.signs, '')
        .split(',')
        .map((key) => text(key)),
      seed: num(p.seed, seed),
    }),
  minimarket: (p, seed) => minimarket(text(str(p.sign, 'sign.wargaMart')), num(p.seed, seed)),
};

export const isPropModel = (model: unknown): model is PropModel =>
  typeof model === 'string' && (PROP_MODELS as readonly string[]).includes(model);
