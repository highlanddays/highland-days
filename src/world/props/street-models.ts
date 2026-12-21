import { Group, Mesh, type Material, type Object3D } from 'three';
import { STREET_MODELS } from '../../config/world';
import { asset, assetReady, fit, sizeOf } from './assets';
import { fenceLayout } from './logic';
import { lettering } from './signs';

export type StreetModel = keyof typeof STREET_MODELS;

function tag<T extends Object3D>(object: T, kind: StreetModel): T {
  object.traverse((node) => {
    if (node instanceof Mesh && !Array.isArray(node.material)) (node.material as Material).userData.streetModel = kind;
  });
  return object;
}

function model(kind: StreetModel, height: number, yaw: number): Object3D | null {
  const { file } = STREET_MODELS[kind];
  if (!assetReady(file)) return null;
  const holder = tag(fit(asset(file), height), kind);
  holder.rotation.y = yaw;
  return holder;
}

const inner = (holder: Object3D): Object3D => holder.children[0] ?? holder;

const named = (name: string): Group => {
  const g = new Group();
  g.name = name;
  return g;
};

export function parkBench(): Group {
  const g = named('bangku');
  const { height, yaw } = STREET_MODELS.bench;
  const bench = model('bench', height, yaw);
  if (bench) g.add(bench);
  return g;
}

export function haystack(seed = 0): Group {
  const g = named('jerami');
  const { height, yaw } = STREET_MODELS.haystack;
  const hay = model('haystack', height, yaw + seed * Math.PI * 2);
  if (hay) g.add(hay);
  return g;
}

export function woodFence(length: number): Group {
  const g = named('pagar-kayu');
  const { file, height, segment, yaw } = STREET_MODELS.fence;
  if (!assetReady(file)) return g;
  const { offsets } = fenceLayout(length, segment);
  const step = length / offsets.length;
  for (const x of offsets) {
    const part = tag(fit(asset(file), height), 'fence');
    part.scale.z *= step / sizeOf(part).z;
    part.rotation.y = yaw;
    part.position.x = x;
    g.add(part);
  }
  return g;
}

export function hangingSign(text: string): Group {
  const g = named('papan-nama');
  const { height, yaw, board, ink, font } = STREET_MODELS.sign;
  const sign = model('sign', height, yaw);
  if (!sign) return g;
  if (text) {
    const { mesh: front } = lettering(text, { ink, font }, board.h, board.w);
    const back = front.clone();
    front.position.set(board.x, board.y, board.z);
    back.position.set(board.x, board.y, -board.z);
    back.rotation.y = Math.PI;
    inner(sign).add(front, back);
  }
  return g.add(sign);
}

export function noticeBoard(label: string): Group {
  const g = named('bulletin-board');
  const { height, yaw, header, background, ink } = STREET_MODELS.notice;
  const board = model('notice', height, yaw);
  if (!board) return g;
  if (label) {
    const { mesh } = lettering(label, { background, ink }, header.h, header.w);
    mesh.name = 'judul-papan';
    mesh.position.set(header.x, header.y, header.z);
    mesh.rotation.y = Math.PI / 2;
    inner(board).add(mesh);
  }
  return g.add(board);
}
