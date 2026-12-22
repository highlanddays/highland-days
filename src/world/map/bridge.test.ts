import { describe, expect, it } from 'vitest';
import { BRIDGE } from '../../config/world';
import { PLAYER } from '../../config/balance';
import {
  archOf,
  bodyBlocked,
  bridgeAt,
  bridgeBox,
  bridgeGuide,
  bridgesOf,
  deckAt,
  railBlocked,
  standHeight,
  walkLevel,
  type AreaData,
  type MapObject,
} from './logic';

const W = 8;
const H = 6;
function river(objects: MapObject[] = []): AreaData {
  const terrain = Array.from({ length: W * H }, (_, i) => (i % W >= 3 && i % W <= 5 ? 'water' : 'grass'));
  return {
    id: 'r',
    width: W,
    height: H,
    terrain,
    heights: Array.from({ length: W * H }, () => 0),
    farmable: [],
    collisions: [],
    objects,
    spawns: {},
    settings: {},
  };
}
const bridge = (x: number, y: number, w: number, h: number, style = 'wood'): MapObject => ({
  id: 9,
  kind: 'bridge',
  name: '',
  x,
  y,
  w,
  h,
  props: { style },
});
const body = { ...PLAYER, maxStep: PLAYER.maxStep };

describe('jembatan', () => {
  it('arah & tinggi lantai otomatis dari tepian kedua ujung', () => {
    const [b] = bridgesOf(river([bridge(2.8, 2, 3.4, 2, 'concrete')]));
    expect(b).toMatchObject({ angle: 0, length: 3.4, width: 2, style: 'concrete', arch: 0, rails: false });
    expect(b?.deck).toBeCloseTo(BRIDGE.deck);
    expect(bridgesOf(river([bridge(4, 0.5, 1, 5, 'concrete')]))[0]).toMatchObject({
      angle: Math.PI / 2,
      length: 5,
      width: 1,
      style: 'concrete',
    });
  });

  it('jembatan miring mengikuti sudut jalan: pijakan, lengkung dek & pagar ikut berputar (P1B-24)', () => {
    const angle = Math.PI / 6;
    const box = bridgeBox(4, 3, 4, 1.6, angle);
    const a = river([{ ...bridge(box.x, box.y, box.w, box.h), props: { style: 'wood', angle, length: 4, width: 1.6, rails: true } }]);
    const [b] = bridgesOf(a);
    expect(b).toMatchObject({ cx: 4, cy: 3, length: 4, width: 1.6, rails: true });
    const at = (u: number, v: number) =>
      [4 + Math.cos(angle) * u - Math.sin(angle) * v, 3 + Math.sin(angle) * u + Math.cos(angle) * v] as const;
    expect(bridgeAt(a, ...at(0, 0))).not.toBeNull();
    expect(bridgeAt(a, ...at(1.8, 0.6))).not.toBeNull();
    expect(bridgeAt(a, box.x + 0.05, box.y + 0.05)).toBeNull();
    expect(bridgeAt(a, ...at(0, 1.2))).toBeNull();
    const [mx, my] = at(0, 0);
    const [ex, ey] = at(-1.9, 0);
    if (b) expect(deckAt(b, mx, my)).toBeGreaterThan(deckAt(b, ex, ey) + 0.2);
    expect(railBlocked(a, ...at(0.5, 0), PLAYER.radius)).toBe(false);
    expect(railBlocked(a, ...at(0.5, 0.75), PLAYER.radius)).toBe(true);
    expect(railBlocked(a, ...at(0.5, -0.75), PLAYER.radius)).toBe(true);
    expect(railBlocked(a, ...at(3.5, 0.75), PLAYER.radius)).toBe(false);
  });

  it('pemandu jembatan: tekan arah kurang lebih searah jembatan miring → gerak diluruskan mengikuti jembatan; menyamping tetap menyamping', () => {
    const angle = Math.PI / 6;
    const box = bridgeBox(4, 3, 4, 1.6, angle);
    const a = river([{ ...bridge(box.x, box.y, box.w, box.h), props: { style: 'wood', angle, length: 4, width: 1.6, rails: true } }]);
    const down = bridgeGuide(a, 4, 3, { x: 1, y: 0 });
    expect(down.x).toBeCloseTo(Math.cos(angle));
    expect(down.y).toBeCloseTo(Math.sin(angle));
    const back = bridgeGuide(a, 4, 3, { x: -1, y: 0 });
    expect(back.x).toBeCloseTo(-Math.cos(angle));
    const side = { x: -Math.sin(angle), y: Math.cos(angle) };
    expect(bridgeGuide(a, 4, 3, side)).toEqual(side);
    expect(bridgeGuide(a, 0.2, 0.2, { x: 1, y: 0 })).toEqual({ x: 1, y: 0 });
    expect(bridgeGuide(a, 4, 3, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('di atas jembatan pemain berdiri di lantai, bukan di dasar sungai', () => {
    const a = river([bridge(2.8, 2, 3.4, 2, 'concrete')]);
    expect(standHeight(a, 4.5, 3)).toBeCloseTo(BRIDGE.deck);
    expect(walkLevel(a, 4.5, 3)).toBeCloseTo(BRIDGE.deck);
    expect(standHeight(a, 4.5, 5)).toBeLessThan(0);
    expect(bridgeAt(a, 4.5, 5)).toBeNull();
  });

  it('air dalam bisa dilalui: lewat jembatan di atasnya, atau berenang tanpa jembatan (P1B-06c)', () => {
    const a = river([bridge(2.8, 2, 3.4, 2)]);
    expect(bodyBlocked(a, 4.5, 3, walkLevel(a, 4.4, 3), body)).toBe(false);
    expect(walkLevel(a, 4.5, 3)).toBeGreaterThan(walkLevel(river(), 4.5, 3));
    expect(bodyBlocked(river(), 4.5, 3, 0, body)).toBe(false);
  });

  it('naik dari tepian ke lantai jembatan tidak melebihi langkah maksimum', () => {
    expect(BRIDGE.deck).toBeLessThan(PLAYER.maxStep);
  });

  it('jembatan kayu melengkung: ujung setinggi lantai, puncak di tengah, pijakan pemain ikut busur', () => {
    const a = river([bridge(1, 2, 6, 2)]);
    const [b] = bridgesOf(a);
    if (!b) throw new Error('jembatan tidak ada');
    expect(b.arch).toBeCloseTo(BRIDGE.arch.wood);
    expect(deckAt(b, 1, 3)).toBeCloseTo(b.deck);
    expect(deckAt(b, 7, 3)).toBeCloseTo(b.deck);
    expect(deckAt(b, 4, 3)).toBeCloseTo(b.deck + b.arch);
    expect(standHeight(a, 2.5, 3)).toBeGreaterThan(b.deck);
    expect(standHeight(a, 2.5, 3)).toBeLessThan(standHeight(a, 4, 3));
    expect(walkLevel(a, 4, 3)).toBeCloseTo(b.deck + b.arch);
  });

  it('busur dibatasi supaya tetap bisa didaki; properti arch bisa mengganti, beton datar', () => {
    const short = archOf('wood', 1.5);
    expect(short).toBeLessThan(BRIDGE.arch.wood);
    expect((short * Math.PI) / 1.5).toBeLessThanOrEqual(BRIDGE.maxSlope + 1e-9);
    expect(archOf('wood', 8, 0.2)).toBe(0.2);
    expect(archOf('concrete', 8)).toBe(0);
    const flat = bridgesOf(river([{ ...bridge(1, 2, 6, 2), props: { style: 'wood', arch: 0 } }]))[0];
    expect(flat?.arch).toBe(0);
  });

  it('pemain bisa berjalan menyeberangi busur dari ujung ke ujung tanpa tertahan', () => {
    const a = river([bridge(1, 2, 6, 2)]);
    let from = walkLevel(a, 0.6, 3);
    for (let x = 0.6; x <= 7.4; x += 0.05) {
      expect(bodyBlocked(a, x, 3, from, body), `x=${x.toFixed(2)}`).toBe(false);
      from = walkLevel(a, x, 3);
    }
  });

  it('dermaga (pier) datar, lantainya sedikit lebih tinggi dari pangkal, dan ujung lautnya berpagar (P1B-18a)', () => {
    const box = bridgeBox(4, 3, 6, 1.6, 0);
    const a = river([{ ...bridge(box.x, box.y, box.w, box.h), props: { style: 'pier', angle: 0, length: 6, width: 1.6, rails: true } }]);
    const [b] = bridgesOf(a);
    if (!b) throw new Error('dermaga tidak ada');
    expect(b.arch).toBe(0);
    expect(archOf('pier', 10)).toBe(0);
    expect(b.deck).toBeCloseTo(BRIDGE.pier.deck);
    expect(BRIDGE.pier.deck).toBeLessThanOrEqual(PLAYER.maxStep);
    expect(deckAt(b, 2, 3)).toBeCloseTo(deckAt(b, 6, 3));
    expect(railBlocked(a, 6.9, 3, PLAYER.radius)).toBe(true);
    expect(railBlocked(a, 1.1, 3, PLAYER.radius)).toBe(false);
    expect(railBlocked(a, 4, 3, PLAYER.radius)).toBe(false);
    expect(railBlocked(a, 4, 3.75, PLAYER.radius)).toBe(true);
    let from = walkLevel(a, 0.6, 3);
    for (let x = 0.6; x <= 6.4; x += 0.05) {
      expect(bodyBlocked(a, x, 3, from, body), `x=${x.toFixed(2)}`).toBe(false);
      from = walkLevel(a, x, 3);
    }
  });
});
