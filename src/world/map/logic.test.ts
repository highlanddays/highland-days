import { describe, expect, it } from 'vitest';
import { doorTargets, isBlocked, type AreaData } from './logic';

const W = 4;
const H = 3;
const area: AreaData = {
  id: 'a',
  width: W,
  height: H,
  terrain: ['grass', 'grass', 'grass', 'grass', 'grass', 'water', 'grass', 'grass', 'grass', 'grass', 'grass', 'grass'],
  heights: new Array<number>(W * H).fill(0),
  farmable: new Array<boolean>(W * H).fill(false),
  collisions: [{ x: 2, y: 0, w: 1, h: 2 }],
  objects: [
    { id: 1, kind: 'spawn', name: '', x: 1, y: 1, w: 0, h: 0, props: { id: 'start' } },
    { id: 2, kind: 'door', name: '', x: 1, y: 1, w: 0, h: 0, props: { targetArea: 'kos_a', targetSpawn: 'pintu' } },
    { id: 3, kind: 'door', name: '', x: 3, y: 2, w: 0, h: 0, props: { targetArea: 'kos_a', targetSpawn: 'belakang' } },
  ],
  spawns: { start: { x: 1, y: 1 } },
  settings: {},
};

describe('helper area', () => {
  it.each([
    [0.5, 0.5, false],
    [1.5, 1.5, true],
    [2.5, 0.5, true],
    [-0.1, 1, true],
    [4, 1, true],
    [3.5, 2.5, false],
  ])('isBlocked(%s, %s) = %s (air, tabrakan, tepi peta)', (x, y, blocked) => {
    expect(isBlocked(area, x, y)).toBe(blocked);
  });
  it('doorTargets mendaftar area tujuan unik', () => {
    expect(doorTargets(area)).toEqual(['kos_a']);
  });
});
