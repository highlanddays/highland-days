import { describe, expect, it } from 'vitest';
import { BRIDGE } from '../../config/world';
import { PLAYER } from '../../config/balance';
import { archOf, bodyBlocked, bridgeAt, bridgesOf, deckAt, standHeight, walkLevel, type AreaData, type MapObject } from './logic';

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
    tileset: { image: '', columns: 1, rows: 1, terrainTiles: {} },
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
    expect(b).toMatchObject({ along: 'x', style: 'concrete', arch: 0 });
    expect(b?.deck).toBeCloseTo(BRIDGE.deck);
    expect(bridgesOf(river([bridge(4, 0.5, 1, 5, 'concrete')]))[0]).toMatchObject({ along: 'y', style: 'concrete' });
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
});
