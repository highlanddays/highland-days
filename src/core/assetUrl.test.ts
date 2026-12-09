import { describe, expect, it } from 'vitest';
import { ASSET_VERSION, assetUrl, versioned } from './assetUrl';

describe('URL aset berversi', () => {
  it('versi = hash isi folder aset (10 karakter hex)', () => {
    expect(ASSET_VERSION).toMatch(/^[0-9a-f]{10}$/);
  });

  it('menambah ?v= pada path aset', () => {
    expect(assetUrl('world/bandung.json', 'abc')).toBe('/assets/world/bandung.json?v=abc');
  });

  it('URL hasil resolve relatif tetap diberi versi tanpa merusak path', () => {
    const map = new URL('http://x/assets/world/bandung.json?v=old');
    expect(versioned(new URL('bandung/0_0.json', map), 'abc').href).toBe('http://x/assets/world/bandung/0_0.json?v=abc');
    expect(versioned(map, 'new').search).toBe('?v=new');
  });
});
