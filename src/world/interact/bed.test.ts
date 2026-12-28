import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readBaked } from '../vector/load';

const areaOf = (id: string) => {
  const { area } = readBaked(JSON.parse(readFileSync(`public/assets/world/${id}.json`, 'utf8')));
  if (!area) throw new Error(id);
  return area;
};

describe('kasur tidur pas dengan modelnya (P1B-41)', () => {
  it.each(['kos_a', 'rumah_pemain'])('%s: kotak interaksi kasur berpusat tepat di model kasur', (id) => {
    const area = areaOf(id);
    const beds = area.objects.filter((o) => o.kind === 'interact' && o.props.action === 'bed');
    expect(beds.length).toBeGreaterThan(0);
    for (const bed of beds) {
      const model = area.objects.find(
        (o) =>
          o.kind === 'prop' &&
          o.props.model === 'bed' &&
          Math.abs(o.x - (bed.x + bed.w / 2)) < 1e-6 &&
          Math.abs(o.y - (bed.y + bed.h / 2)) < 1e-6,
      );
      expect(model, `kasur ${String(bed.id)} di ${id}`).toBeDefined();
    }
  });
});
