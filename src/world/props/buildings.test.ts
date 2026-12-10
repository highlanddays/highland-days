import { Box3, Mesh, type Material, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DOOR, WINDOW, building, doorUnit, glass, windowUnit } from './buildings';

const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh) out.push(o as Mesh);
  });
  return out;
};

const names = (root: Object3D) => meshes(root).map((m) => (m.material as Material).name);

describe('jendela, pintu & atap berdetail', () => {
  beforeAll(() => {
    const context = { fillStyle: '', fillRect: () => undefined };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('jendela: kaca bersama di dalam kusen bervolume, bovenlicht nako bersekat, ambang menjorok', () => {
    const win = windowUnit({ trim: '#ffffff', bars: false, shutters: '' });
    const louvres = meshes(win).filter((m) => m.name === 'nako');
    expect(louvres).toHaveLength(WINDOW.nako);
    for (const l of louvres) expect(l.material).toBe(glass());
    const panes = meshes(win).filter((m) => m.material === glass() && m.name !== 'nako');
    expect(panes).toHaveLength(1);
    const box = new Box3().setFromObject(win);
    expect(box.max.z).toBeGreaterThan(WINDOW.depth / 2);
    expect(box.max.x - box.min.x).toBeGreaterThan(WINDOW.w + WINDOW.frame * 2);
    const pane = new Box3().setFromObject(panes[0] ?? win);
    expect(pane.max.z).toBeLessThan(box.max.z - 0.05);
    expect(meshes(windowUnit({ trim: '#ffffff', bars: true, shutters: '#4f8a5a' })).length).toBeGreaterThan(meshes(win).length + 5);
    expect(glass()).toBe(glass());
    expect(glass().name).toBe('glass');
  });

  it('pintu: daun berpanel timbul, gagang logam, kusen tiga sisi', () => {
    const door = doorUnit('#7a4a28', '#f3ead6');
    const [cols, rows] = DOOR.panels;
    const all = meshes(door);
    expect(all).toHaveLength(1 + cols * rows + 2 + 3);
    expect(names(door).filter((n) => n === `metal:${DOOR.handle}`)).toHaveLength(2);
    const box = new Box3().setFromObject(door);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeGreaterThan(DOOR.h);
  });

  it('bubungan genteng bulat; limasan punya 4 jurai + bubungan; seng tetap bubungan kotak', () => {
    const caps = (o: Object3D) => meshes(o).filter((m) => m.name === 'roof-cap').length;
    expect(caps(building({ roof: 'gable' }))).toBe(1);
    expect(caps(building({ roof: 'hip', w: 6, d: 4 }))).toBe(5);
    expect(caps(building({ roof: 'hip', w: 4, d: 4 }))).toBe(4);
    expect(caps(building({ roof: 'gable', zinc: true }))).toBe(0);
    expect(caps(building({ roof: 'flat' }))).toBe(0);
    const house = building({ roof: 'hip', windows: 2 });
    expect(names(house)).toContain('glass');
    expect(meshes(house).filter((m) => m.parent?.name === 'door')).not.toHaveLength(0);
  });

  it('jendela, daun jendela & meteran listrik tidak menabrak pintu (P1B-13)', () => {
    const bump = (a: Box3, b: Box3) => a.clone().expandByScalar(-0.005).intersectsBox(b.clone().expandByScalar(-0.005));
    for (const w of [4, 5, 6, 7, 8])
      for (const windows of [1, 2, 3])
        for (const doorX of [-1.5, -0.8, 0, 0.6, 1.2])
          for (const shutters of ['', '#3f6e9a'])
            for (const wall of ['plaster', 'planks'] as const) {
              const house = building({ w, windows, doorX, shutters, wall });
              house.updateMatrixWorld(true);
              const door = house.children.find((c) => c.name === 'door');
              if (!door) throw new Error('pintu hilang');
              const blockers = [
                new Box3().setFromObject(door),
                ...house.children.filter((c) => c.name === 'meter').map((m) => new Box3().setFromObject(m)),
              ];
              const wins = house.children.filter((c) => c.name === 'window').map((c) => new Box3().setFromObject(c));
              const tag = JSON.stringify({ w, windows, doorX, shutters, wall });
              for (const win of wins) for (const block of blockers) expect(bump(win, block), tag).toBe(false);
              for (const [i, a] of wins.entries()) for (const other of wins.slice(i + 1)) expect(bump(a, other), tag).toBe(false);
            }
  });
});
