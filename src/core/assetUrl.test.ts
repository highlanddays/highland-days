import { describe, expect, it } from 'vitest';
import { ASSET_BASE, ASSET_VERSION, assetBase, assetHash, assetUrl, versioned } from './assetUrl';

describe('URL aset berversi', () => {
  it('versi = hash isi folder aset (10 karakter hex)', () => {
    expect(ASSET_VERSION).toMatch(/^[0-9a-f]{10}$/);
  });

  it('menambah ?v= pada path aset', () => {
    expect(assetUrl('world/bandung.json', 'abc')).toBe('/assets/world/bandung.json?v=abc');
  });

  it('tanpa versi eksplisit memakai hash file yang sama dengan unduhan, supaya cache browser terpakai (P1B-14)', () => {
    const [path, , hash] = __ASSET_MANIFEST__.find(([p]) => p.endsWith('.ktx2')) ?? ['', 0, ''];
    expect(hash).toMatch(/^[0-9a-f]{10}$/);
    expect(assetHash(path)).toBe(hash);
    expect(assetUrl(path)).toBe(`/assets/${path}?v=${hash}`);
    expect(assetUrl('tidak/ada.json')).toBe(`/assets/tidak/ada.json?v=${ASSET_VERSION}`);
  });

  it('asal aset: CDN aset kalau diatur saat build, kalau tidak dari asal game (P0-16)', () => {
    expect(assetBase('', '/')).toBe('/');
    expect(assetBase('https://aset.pages.dev', '/')).toBe('https://aset.pages.dev/');
    expect(assetBase('https://aset.pages.dev//', '/sub/')).toBe('https://aset.pages.dev/');
    expect(ASSET_BASE).toBe('/');
  });

  it('URL hasil resolve relatif tetap diberi versi tanpa merusak path', () => {
    const map = new URL('http://x/assets/world/bandung.json?v=old');
    expect(versioned(new URL('bandung/0_0.json', map), 'abc').href).toBe('http://x/assets/world/bandung/0_0.json?v=abc');
    expect(versioned(map, 'new').search).toBe('?v=new');
  });
});
