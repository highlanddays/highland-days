import { Box3, Mesh, PlaneGeometry, type MeshStandardMaterial, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SHOP_SIGN_STYLES, SHOP_SIGNS, SIGNS } from '../../config/world';
import { applyGlow } from '../../render/glow';
import { warung } from './bandung';
import { bulletinBoard } from './boards';
import { building } from './buildings';
import { foodCart } from './street';
import { letteringTexture, placeSign, shopSign, streetSign } from './signs';

const named = (root: Object3D, name: string): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.name === name) out.push(o as Mesh);
  });
  return out;
};

const strokes: string[] = [];

describe('papan nama tempat & plang nama jalan', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      font: '',
      textAlign: '',
      textBaseline: '',
      fillRect: () => undefined,
      fillText: () => undefined,
      strokeRect: () => strokes.push('rect'),
      measureText: (text: string) => ({ width: text.length * 50 }),
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('tulisan dirender beresolusi tinggi dengan lebar mengikuti panjang teks', () => {
    const short = letteringTexture('Taman', { ink: '#fff' });
    const long = letteringTexture('Kebun Warga', { ink: '#fff' });
    expect(long.aspect).toBeGreaterThan(short.aspect);
    const canvas = short.texture.image as { height: number };
    expect(canvas.height).toBeGreaterThanOrEqual(SIGNS.text.px);
  });

  it('papan nama kayu: tulisan transparan di depan papan, dua kaki, lebar menyesuaikan teks', () => {
    const sign = placeSign('Kebun Warga');
    expect(named(sign, 'papan')).toHaveLength(1);
    const words = named(sign, 'tulisan');
    expect(words).toHaveLength(1);
    expect((words[0]?.material as MeshStandardMaterial).alphaTest).toBeGreaterThan(0);
    const box = new Box3().setFromObject(sign);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.y).toBeGreaterThan(SIGNS.place.post + SIGNS.place.height);
    expect(box.max.x - box.min.x).toBeLessThan(SIGNS.place.maxWidth + 0.4);
    const wide = new Box3().setFromObject(placeSign('Taman'));
    expect(wide.max.x - wide.min.x).toBeLessThan(box.max.x - box.min.x);
  });

  it('plang jalan hijau bergaris tepi di ujung tiang, terbaca dari dua sisi', () => {
    strokes.length = 0;
    const sign = streetSign('Jl. Buahbatu');
    expect(strokes.length).toBeGreaterThan(0);
    expect(named(sign, 'pelat')).toHaveLength(1);
    const words = named(sign, 'tulisan');
    expect(words).toHaveLength(2);
    expect(Math.abs((words[1]?.rotation.y ?? 0) - Math.PI)).toBeLessThan(1e-6);
    const box = new Box3().setFromObject(sign);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.y).toBeGreaterThan(SIGNS.street.pole.height);
    expect(box.max.x - box.min.x).toBeLessThanOrEqual(SIGNS.street.plate.maxWidth + 0.05);
  });

  it('papan toko punya gaya sesuai jenis: papan, cat tangan, gantung, neon box, spanduk', () => {
    const names = SHOP_SIGN_STYLES.map((style) => shopSign('Ngopi', style, '#d9534a', 2).name);
    expect(new Set(names).size).toBe(SHOP_SIGN_STYLES.length);
    const neon = named(shopSign('Pulsa', 'neon', '#d9534a', 2), 'neon-box')[0];
    const face = neon?.material as MeshStandardMaterial;
    expect(face.emissiveIntensity).toBe(0);
    applyGlow([face], 1);
    expect(face.emissiveIntensity).toBeCloseTo(SHOP_SIGNS.neon.glow);
    applyGlow([face], 0);
    expect(face.emissiveIntensity).toBe(0);
    expect(named(shopSign('Laundry', 'banner', '#3f7fc4', 2), 'spanduk')).toHaveLength(1);
    const box = new Box3().setFromObject(shopSign('Nasi Sunda Mang Ujang', 'board', '#3f6e4a', 2));
    expect(box.max.x - box.min.x).toBeLessThanOrEqual(2.05);
  });

  it('tulisan hanya di bidang depan, tidak pernah dicetak di semua sisi kotak (tanpa bayangan teks di sisi atas)', () => {
    const props = [
      ...SHOP_SIGN_STYLES.map((signStyle) => building({ sign: 'Ngopi', signStyle, awning: '#3b2a20' })),
      warung('Warung'),
      bulletinBoard('Kebun Warga'),
      foodCart('#d9534a', 'Cilok'),
      placeSign('Taman'),
      streetSign('Jl. Buahbatu'),
    ];
    for (const prop of props) {
      let printed = 0;
      prop.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const material = o.material as MeshStandardMaterial;
        if (material.map?.name !== 'tulisan') return;
        printed += 1;
        expect(o.geometry).toBeInstanceOf(PlaneGeometry);
      });
      expect(printed).toBeGreaterThan(0);
    }
  });
});
