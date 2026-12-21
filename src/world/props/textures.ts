import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { filterTexture } from '../../render/look';
import { surfaceTexture } from '../../render/surfaces';

type Paint = (px: (x: number, y: number, w: number, h: number, color: string) => void, rnd: () => number) => void;

const cache = new Map<string, Texture>();

function make(key: string, size: number, paint: Paint): Texture {
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas 2d tidak tersedia');
  let seed = Array.from(key).reduce((s, c) => s + (c.codePointAt(0) ?? 0), 7);
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  paint((x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }, rnd);
  const texture = new CanvasTexture(canvas);
  filterTexture(texture);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  cache.set(key, texture);
  return texture;
}

export const TEX = {
  mulch: () =>
    make('mulch', 64, (px, rnd) => {
      px(0, 0, 64, 64, '#e6e9ec');
      for (let i = 0; i < 26; i++) {
        const y = Math.floor(rnd() * 64);
        const x = Math.floor(rnd() * 64);
        const light = rnd() > 0.5;
        px(x, y, 20 + Math.floor(rnd() * 44), 1, light ? 'rgba(255,255,255,0.3)' : 'rgba(150,156,164,0.18)');
      }
      for (let i = 0; i < 60; i++)
        px(
          Math.floor(rnd() * 64),
          Math.floor(rnd() * 64),
          1 + Math.floor(rnd() * 2),
          1,
          `rgba(120,84,52,${(0.15 + 0.35 * rnd()).toFixed(2)})`,
        );
    }),
  plasterWhite: () =>
    surfaceTexture('plasterWhite') ??
    make('plasterWhite', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#f4f1ea');
      for (let i = 0; i < 46; i++) px(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 1, rnd() > 0.5 ? '#e2ddd2' : '#fbf9f4');
      px(0, 31, 32, 1, '#d9d3c6');
    }),
  roster: () =>
    make('roster', 16, (px) => {
      px(0, 0, 16, 16, '#efe9dc');
      for (const x of [1, 9])
        for (const y of [1, 9]) {
          px(x, y, 6, 6, '#4a4038');
          px(x + 2, y + 2, 2, 2, '#efe9dc');
        }
    }),
  brick: () =>
    surfaceTexture('brick') ??
    make('brick', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#b5583d');
      for (let row = 0; row < 8; row++) {
        px(0, row * 4 + 3, 32, 1, '#d9c7ae');
        for (let col = row % 2 ? 4 : 0; col < 32; col += 8) px(col, row * 4, 1, 3, '#d9c7ae');
        for (let i = 0; i < 3; i++) px(Math.floor(rnd() * 32), row * 4 + Math.floor(rnd() * 3), 2, 1, rnd() > 0.5 ? '#9c4630' : '#c56a4c');
      }
    }),
  bamboo: () =>
    surfaceTexture('bamboo') ??
    make('bamboo', 16, (px) => {
      px(0, 0, 16, 16, '#d8bc7c');
      for (let y = 0; y < 16; y += 4)
        for (let x = 0; x < 16; x += 4) {
          const odd = (x + y) % 8 === 0;
          px(x, y, 4, 2, odd ? '#c4a362' : '#e6cf97');
          px(x, y + 2, 4, 2, odd ? '#e6cf97' : '#c4a362');
          px(x + 3, y, 1, 4, '#a98a4f');
        }
    }),
  roofGray: () =>
    surfaceTexture('roofGray') ??
    make('roofGray', 32, (px) => {
      px(0, 0, 32, 32, '#d6d6d6');
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        px(0, y + 6, 32, 2, '#8c8c8c');
        px(0, y, 32, 1, '#f2f2f2');
        for (let col = row % 2 ? 4 : 0; col < 32; col += 8) px(col, y, 1, 6, '#a8a8a8');
      }
    }),
  zinc: () =>
    surfaceTexture('zinc') ??
    make('zinc', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#a9b0b5');
      for (let x = 0; x < 16; x += 4) {
        px(x, 0, 1, 16, '#cfd5d9');
        px(x + 2, 0, 1, 16, '#858c91');
      }
      for (let i = 0; i < 6; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 2, 1, '#9b6a4a');
    }),

  planks: () =>
    surfaceTexture('planks') ??
    make('planks', 32, (px, rnd) => {
      for (let row = 0; row < 4; row++) {
        const base = ['#b07a46', '#a46f3e', '#ba8650', '#a8723f'][row] ?? '#b07a46';
        px(0, row * 8, 32, 8, base);
        px(0, row * 8 + 7, 32, 1, '#6b4223');
        px(0, row * 8, 32, 1, '#c9965e');
        const seam = Math.floor(rnd() * 24) + 4;
        px(seam, row * 8, 1, 7, '#6b4223');
        for (let i = 0; i < 6; i++) px(Math.floor(rnd() * 32), row * 8 + 2 + Math.floor(rnd() * 4), 2, 1, '#97633a');
      }
    }),
  plaster: () =>
    surfaceTexture('plaster') ??
    make('plaster', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#f1e3c4');
      for (let i = 0; i < 40; i++) px(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 1, rnd() > 0.5 ? '#e3d1ab' : '#f8eed6');
    }),
  roofTiles: () =>
    surfaceTexture('roofTiles') ??
    make('roof', 32, (px) => {
      px(0, 0, 32, 32, '#c9473d');
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        px(0, y + 6, 32, 2, '#8e2f2a');
        px(0, y, 32, 1, '#e26a55');
        for (let col = row % 2 ? 4 : 0; col < 32; col += 8) px(col, y, 1, 6, '#a63a32');
      }
    }),
  stone: () =>
    surfaceTexture('stone') ??
    make('stone', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#7e7a86');
      for (let row = 0; row < 4; row++)
        for (let col = row % 2 ? -6 : 0; col < 32; col += 12) {
          const shade = ['#a29eaa', '#959199', '#aaa6b2'][Math.floor(rnd() * 3)] ?? '#a29eaa';
          px(col + 1, row * 8 + 1, 10, 6, shade);
          px(col + 1, row * 8 + 6, 10, 1, '#6a6672');
          px(col + 1, row * 8 + 1, 10, 1, '#bdb9c4');
        }
    }),
  door: () =>
    make('door', 32, (px) => {
      px(0, 0, 32, 32, '#7a4a28');
      for (let x = 2; x < 32; x += 7) px(x, 0, 1, 32, '#5a341b');
      px(0, 6, 32, 2, '#5a341b');
      px(0, 24, 32, 2, '#5a341b');
      px(24, 15, 3, 3, '#f2c94c');
      px(25, 16, 1, 1, '#fff3b0');
    }),
  window: () =>
    make('window', 32, (px) => {
      px(0, 0, 32, 32, '#f3ead6');
      px(3, 3, 26, 26, '#4a7fa8');
      px(3, 3, 26, 9, '#7fb7dc');
      px(5, 5, 6, 3, '#d8f0ff');
      px(15, 3, 2, 26, '#f3ead6');
      px(3, 15, 26, 2, '#f3ead6');
    }),
  shutter: () =>
    make('shutter', 16, (px) => {
      px(0, 0, 16, 16, '#4f8a5a');
      for (let y = 2; y < 16; y += 3) px(1, y, 14, 1, '#3a6a44');
      px(0, 0, 16, 1, '#6aa874');
    }),
  rolling: () =>
    make('rolling', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#d4d8db');
      for (let y = 0; y < 16; y += 4) {
        px(0, y, 16, 1, '#f1f3f4');
        px(0, y + 3, 16, 1, '#9ea4a8');
      }
      for (let i = 0; i < 5; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 2, 1, '#b8bdc0');
    }),
  bark: () =>
    make('bark', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#7a4b2a');
      for (let i = 0; i < 10; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 12), 1, 4, '#5e3820');
    }),
  rock: () =>
    surfaceTexture('rock') ??
    make('rock', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#8f8b86');
      for (let i = 0; i < 90; i++)
        px(
          Math.floor(rnd() * 31),
          Math.floor(rnd() * 31),
          2,
          1 + Math.floor(rnd() * 2),
          ['#7a7672', '#a39f98', '#86827c'][i % 3] ?? '#7a7672',
        );
    }),
  foliage: () => surfaceTexture('foliage') ?? TEX.leaves(),
  leaves: () =>
    make('leaves', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#3f8f4a');
      for (let i = 0; i < 70; i++)
        px(Math.floor(rnd() * 31), Math.floor(rnd() * 31), 2, 2, ['#2c6b37', '#58a85e', '#357a40'][i % 3] ?? '#2c6b37');
    }),
  soil: () =>
    surfaceTexture('soil') ??
    make('soil', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#7a4a2a');
      for (let y = 2; y < 16; y += 5) px(0, y, 16, 2, '#5e3820');
      for (let i = 0; i < 12; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1, '#94603a');
    }),
  asphalt: () =>
    surfaceTexture('asphalt') ??
    make('asphalt', 64, (px, rnd) => {
      const r = (n: number) => Math.floor(rnd() * n);
      px(0, 0, 64, 64, '#5e5c59');
      for (let i = 0; i < 420; i++) px(r(64), r(64), 1, 1, ['#535150', '#696764', '#4b4a48', '#74716c'][i % 4] ?? '#000');
      for (const [cx, cy, size] of [
        [13, 42, 6],
        [46, 14, 5],
      ] as const)
        for (let i = 0; i < 9; i++) {
          const w = 3 + r(size);
          const h = 2 + r(size - 1);
          px(cx - r(size) + 2, cy - r(size - 1) + 2, w, h, '#575553');
        }
      for (let c = 0; c < 3; c++) {
        let x = r(64);
        let y = r(64);
        for (let k = 0; k < 18; k++) {
          px(x, y, 1, 1, '#3f3e3c');
          x = (x + (rnd() < 0.6 ? 1 : 0) + 64) % 64;
          y = (y + (rnd() < 0.5 ? 1 : -1) + 64) % 64;
        }
      }
      for (let i = 0; i < 26; i++) px(28 + r(9) - 4, 50 + r(7) - 3, 1, 1, '#4a4847');
    }),
  fall: () =>
    make('fall', 32, (px, rnd) => {
      px(0, 0, 32, 32, '#bfe3f7');
      for (let x = 0; x < 32; x += 2) {
        const tone = ['#e9f7ff', '#9fd0ee', '#d4effc', '#ffffff'][Math.floor(rnd() * 4)] ?? '#ffffff';
        const y = Math.floor(rnd() * 32);
        const len = 6 + Math.floor(rnd() * 14);
        px(x, y, 1 + Math.floor(rnd() * 2), len, tone);
        if (y + len > 32) px(x, 0, 1, y + len - 32, tone);
      }
      for (let i = 0; i < 18; i++) px(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 2, '#ffffff');
    }),
  foam: () =>
    make('foam', 32, (px, rnd) => {
      for (let i = 0; i < 70; i++) {
        const s = 1 + Math.floor(rnd() * 3);
        px(Math.floor(rnd() * 32), Math.floor(rnd() * 32), s, s, rnd() > 0.35 ? '#ffffff' : '#d8eefb');
      }
    }),
  curb: () =>
    surfaceTexture('curb') ??
    make('curb', 16, (px, rnd) => {
      px(0, 0, 8, 16, '#2f2f33');
      px(8, 0, 8, 16, '#e9e5da');
      for (let i = 0; i < 14; i++) {
        const x = Math.floor(rnd() * 16);
        px(x, Math.floor(rnd() * 16), 1, 1, x < 8 ? '#3d3d42' : '#d6d1c4');
      }
      px(0, 15, 16, 1, '#00000040');
    }),
  paving: () =>
    surfaceTexture('paving') ??
    make('paving', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#b9aea0');
      for (const r of [0, 8]) {
        px(0, r, 16, 1, '#968b7e');
        for (let k = (r / 8) * 4; k < 16; k += 8) px(k, r, 1, 8, '#968b7e');
      }
      for (let i = 0; i < 10; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1, '#c9bfb2');
    }),
  andesite: () =>
    surfaceTexture('andesite') ??
    make('andesite', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#6a6c69');
      for (let i = 0; i < 24; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1, rnd() > 0.5 ? '#585a58' : '#7c7e7a');
    }),
  woodFine: () =>
    surfaceTexture('woodFine') ??
    make('woodFine', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#9a6a3e');
      for (let y = 0; y < 16; y += 3) px(0, y, 16, 1, rnd() > 0.5 ? '#8a5c34' : '#a87648');
    }),
  fabric: () =>
    surfaceTexture('fabric') ??
    make('fabric', 8, (px) => {
      px(0, 0, 8, 8, '#d6d6d6');
      for (let x = 0; x < 8; x += 2) px(x, 0, 1, 8, '#c4c4c4');
    }),
  bambooCulm: () =>
    surfaceTexture('bambooCulm') ??
    make('bambooCulm', 16, (px) => {
      px(0, 0, 16, 16, '#7ea04c');
      px(0, 0, 16, 1, '#a08a4a');
      px(0, 13, 16, 2, '#b9c6a0');
    }),
  ijuk: () =>
    surfaceTexture('ijuk') ??
    make('ijuk', 16, (px, rnd) => {
      px(0, 0, 16, 16, '#26211c');
      for (let x = 0; x < 16; x++) px(x, 0, 1, 16, rnd() > 0.5 ? '#3a2f24' : '#1b1815');
      for (let y = 0; y < 16; y += 4) px(0, y, 16, 1, '#141210');
    }),
  ceramic: () =>
    surfaceTexture('ceramic') ??
    make('ceramic', 32, (px) => {
      px(0, 0, 32, 32, '#f1eee8');
      for (let k = 0; k < 32; k += 4) {
        px(0, k, 32, 1, '#c9c4ba');
        px(k, 0, 1, 32, '#c9c4ba');
      }
    }),
};

export const awning = (a: string, b: string): Texture =>
  make(`awning:${a}:${b}`, 16, (px) => {
    for (let x = 0; x < 16; x += 4) px(x, 0, 2, 16, a);
    for (let x = 2; x < 16; x += 4) px(x, 0, 2, 16, b);
    px(0, 14, 16, 2, '#00000033');
  });

export function repeated(texture: Texture, repeatX: number, repeatY: number): Texture {
  const t = texture.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

export const grime = (kind: 'streak' | 'splash'): Texture =>
  make(`grime:${kind}`, 64, (px, rnd) => {
    for (let x = 0; x < 64; x++) {
      const reach = (kind === 'streak' ? 0.25 + 0.75 * rnd() ** 2 : 0.45 + 0.55 * rnd()) * 64;
      const depth = 0.55 + 0.45 * rnd();
      for (let d = 0; d < reach; d += 2) {
        const a = (depth * (1 - d / reach) ** 1.6).toFixed(3);
        const y = kind === 'streak' ? d : 62 - d;
        px(x, y, 1, 2, kind === 'streak' ? `rgba(54,50,44,${a})` : `rgba(58,62,42,${a})`);
      }
    }
  });
