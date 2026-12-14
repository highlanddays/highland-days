import { describe, expect, it } from 'vitest';
import palette from '../../content/avatar-palette.json';
import warga from '../../content/npcs/warga.json';
import { AVATAR, NPC } from '../../config/world';
import { AVATAR_REGIONS } from '../../entities/player/appearance';
import { blinkAt } from '../../entities/player/face';
import { avatarPaletteSchema } from '../outfits/schema';
import { TIERS } from '../../config/graphics';
import {
  anchorOf,
  missingColors,
  npcColors,
  npcFaceStart,
  npcIdleTime,
  npcLook,
  npcPlace,
  npcSeed,
  npcVisibility,
  npcBlocks,
} from './logic';
import { npcFileSchema } from './schema';

const swatches = avatarPaletteSchema.parse(palette);
const defs = npcFileSchema.parse(warga).npcs;
const area = {
  objects: [{ kind: 'npc_anchor', x: 10, y: 20, w: 1, h: 1, props: { id: 'toko' } }],
  spawns: { toko: { x: 0, y: 0 }, alun: { x: 5, y: 6 } },
};

describe('warga NPC memakai karakter baru (P1B-08d1)', () => {
  it('data warga valid, fiksi docs/18, dan setiap warna merujuk palet avatar', () => {
    expect(defs.length).toBeGreaterThanOrEqual(5);
    for (const def of defs) {
      expect(missingColors(def, swatches), def.id).toEqual([]);
      expect(Object.keys(def.colors).sort(), def.id).toEqual([...AVATAR_REGIONS].sort());
    }
    expect(new Set(defs.map((d) => d.body))).toEqual(new Set(['female', 'male']));
  });

  it('setiap warga berpenampilan berbeda (tidak ada dua warga kembar)', () => {
    const looks = defs.map((d) => JSON.stringify(npcLook(d, swatches)));
    expect(new Set(looks).size).toBe(defs.length);
  });

  it('id warna diterjemahkan ke hex palet; id tak dikenal dilewati & dilaporkan', () => {
    const def = { colors: { hair: 'hitam', skin: 'tidak-ada' } };
    expect(npcColors(def, swatches)).toEqual({ hair: '#1d1716' });
    expect(missingColors(def, swatches)).toEqual(['skin:tidak-ada']);
  });

  it('titik NPC: anchor peta didahulukan, lalu spawn, lalu digeser offset', () => {
    expect(anchorOf(area, 'toko')).toEqual({ x: 10.5, y: 20.5 });
    expect(anchorOf(area, 'alun')).toEqual({ x: 5, y: 6 });
    expect(anchorOf(area, 'hilang')).toBeNull();
    expect(npcPlace({ anchor: 'alun', offset: [2, -1], facing: 'w' }, area)).toEqual({ x: 7, y: 5, facing: 'w' });
    expect(npcPlace({ anchor: 'hilang', offset: [0, 0], facing: 's' }, area)).toBeNull();
  });

  it('benih per warga tetap & berbeda, sehingga gerak diam tidak serempak', () => {
    const seeds = defs.map((d) => npcSeed(d.id));
    for (const s of seeds) expect(s).toBeGreaterThanOrEqual(0);
    for (const s of seeds) expect(s).toBeLessThan(1);
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(npcSeed('npc_revy')).toBe(npcSeed('npc_revy'));
    const times = seeds.map((s) => npcIdleTime(0, s));
    expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(NPC.idleCycle / 4);
  });

  it('siklus diam NPC berulang mulus: kelipatan napas, memuat semua gerak santai, tidak sampai duduk', () => {
    const { acts, idle } = AVATAR;
    expect((NPC.idleCycle / idle.sway) % 1).toBeCloseTo(0, 9);
    expect((NPC.idleCycle / idle.period) % 1).toBeCloseTo(0, 9);
    expect(NPC.idleCycle).toBeGreaterThan(acts.fidget.at + acts.fidget.length + acts.fade);
    expect(NPC.idleCycle).toBeLessThan(acts.sit.at);
    expect(npcIdleTime(NPC.idleCycle * 3 + 1, 0)).toBeCloseTo(1, 9);
    expect(npcIdleTime(5, 0.5)).toBeCloseTo(5 + NPC.idleCycle / 2, 9);
  });

  it('jam wajah warga berbeda-beda tapi selalu mulai dengan mata terbuka', () => {
    const starts = defs.map((d) => npcFaceStart(d.id));
    for (const s of starts) expect(blinkAt(s)).toBe(0);
    expect(new Set(starts).size).toBe(starts.length);
    expect(npcFaceStart('npc_revy')).toBe(npcFaceStart('npc_revy'));
  });

  it('warga jauh disembunyikan, yang agak jauh tanpa bayangan, hanya N terdekat per tingkat; jangkauan menyempit di Rendah', () => {
    const reach = { show: 30, shadow: 12, animate: 18, max: 2 };
    expect(npcVisibility([5, 20, 31], reach)).toEqual([
      { shown: true, shadow: true, animate: true },
      { shown: true, shadow: false, animate: false },
      { shown: false, shadow: false, animate: false },
    ]);
    expect(npcVisibility([25, 3, 9, 4], reach).map((v) => v.shown)).toEqual([false, true, false, true]);
    expect(npcVisibility([7, 7, 7], { ...reach, max: 1 }).map((v) => v.shown)).toEqual([true, false, false]);
    expect(NPC.reach.low.max).toBeLessThan(NPC.reach.balanced.max);
    expect(NPC.reach.balanced.max).toBeLessThanOrEqual(NPC.reach.high.max);
    for (const tier of TIERS) {
      expect(NPC.reach[tier].shadow).toBeLessThanOrEqual(NPC.reach[tier].show);
      expect(NPC.reach[tier].animate).toBeLessThanOrEqual(NPC.reach[tier].show);
    }
    expect(NPC.reach.low.animate).toBeLessThan(NPC.reach.balanced.animate);
    expect(NPC.reach.low.show).toBeLessThan(NPC.reach.balanced.show);
    expect(NPC.reach.balanced.show).toBeLessThanOrEqual(NPC.reach.high.show);
    expect(NPC.texture.low).toBeLessThan(NPC.texture.balanced);
    expect(NPC.texture.high).toBeLessThanOrEqual(1024);
  });

  it('warga padat: pemain tidak bisa masuk ke badan warga, tapi selalu bisa menjauh kalau terlanjur menempel', () => {
    const npcs = [{ x: 10, y: 10 }];
    const r = 0.28;
    const gap = r + NPC.radius;
    expect(npcBlocks(npcs, 10 + gap - 0.05, 10, 11, 10, r)).toBe(true);
    expect(npcBlocks(npcs, 10 + gap + 0.05, 10, 11, 10, r)).toBe(false);
    expect(npcBlocks(npcs, 10.2, 10, 10.1, 10, r)).toBe(false);
    expect(npcBlocks(npcs, 10.05, 10, 10.1, 10, r)).toBe(true);
    expect(npcBlocks([], 10, 10, 11, 10, r)).toBe(false);
    expect(npcBlocks([{ x: 0, y: 0 }, ...npcs], 10.3, 10.3, 11, 11, r)).toBe(true);
  });
});
