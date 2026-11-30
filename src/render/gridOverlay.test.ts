import { describe, expect, it } from 'vitest';
import { GRID_OVERLAY } from '../config/world';
import { elevation } from '../world/map/logic';
import { bakeVector } from '../world/vector/bake';
import { readBaked } from '../world/vector/load';
import { GridOverlay } from './gridOverlay';

const { baked } = bakeVector({
  id: 'uji_overlay',
  width: 20,
  height: 12,
  settings: { relief: 1 },
  shapes: [
    { kind: 'hill', x: 8, z: 6, rx: 4, rz: 3, height: 1.2 },
    {
      kind: 'pond',
      points: [
        [13, 3],
        [18, 3],
        [18, 9],
        [13, 9],
      ],
    },
  ],
  objects: [{ kind: 'spawn', x: 1, y: 1, props: { id: 'start' } }],
});
const area = readBaked(baked).area;
if (!area) throw new Error('area uji gagal dimuat');

describe('overlay grid', () => {
  it('tersembunyi kalau tidak memegang apa pun', () => {
    const grid = new GridOverlay();
    grid.update(area, { x: 8, y: 6, facing: 's' }, null);
    expect(grid.mesh.visible).toBe(false);
    expect(grid.state().visible).toBe(false);
  });

  it('menempel di permukaan tanah yang melengkung di sekitar pemain', () => {
    const grid = new GridOverlay();
    grid.update(area, { x: 8.4, y: 6.2, facing: 'e' }, 'tool');
    expect(grid.mesh.visible).toBe(true);
    const pos = grid.mesh.geometry.getAttribute('position');
    let spanX = 0;
    for (let k = 0; k < pos.count; k++) {
      expect(pos.getY(k)).toBeCloseTo(elevation(area, pos.getX(k), pos.getZ(k)) + GRID_OVERLAY.lift, 5);
      spanX = Math.max(spanX, Math.abs(pos.getX(k) - 8.5));
    }
    expect(spanX).toBeCloseTo(GRID_OVERLAY.radius);
    expect(grid.state()).toMatchObject({ mode: 'tool', target: { x: 9, y: 6 }, valid: true, center: { x: 8, y: 6 } });
  });

  it('tidak digambar di atas air & menandai sasaran yang tidak bisa dipakai', () => {
    const grid = new GridOverlay();
    grid.update(area, { x: 12.5, y: 6.5, facing: 'e' }, 'seed');
    const pos = grid.mesh.geometry.getAttribute('position');
    const mask = grid.mesh.geometry.getAttribute('gMask');
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      if (x > 13.6 && x < 17.4 && z > 3.6 && z < 8.4) expect(mask.getX(k)).toBe(0);
    }
    expect(grid.state()).toMatchObject({ mode: 'seed', target: { x: 13, y: 6 }, valid: false });
  });
});
