import { BoxGeometry, CompressedTexture, DataTexture, Group, Mesh, MeshStandardMaterial, RGBA_S3TC_DXT5_Format, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { textureBytes, textureMegabytes, texturesOf } from './memory';

describe('perkiraan memori tekstur GPU (P1B-11d, ADR-039)', () => {
  it('gambar biasa = lebar × tinggi × 4 byte, + 1/3 untuk mipmap', () => {
    const t = new Texture({ width: 512, height: 256 });
    expect(textureBytes(t)).toBe(Math.round((512 * 256 * 4 * 4) / 3));
    t.generateMipmaps = false;
    expect(textureBytes(t)).toBe(512 * 256 * 4);
  });

  it('tekstur terkompresi = jumlah byte semua tingkat mipmap', () => {
    const levels = [
      { data: new Uint8Array(1024), width: 32, height: 32 },
      { data: new Uint8Array(256), width: 16, height: 16 },
    ];
    expect(textureBytes(new CompressedTexture(levels, 32, 32, RGBA_S3TC_DXT5_Format))).toBe(1280);
  });

  it('tekstur dipakai bersama dihitung sekali per scene', () => {
    const map = new DataTexture(new Uint8Array(64 * 64 * 4), 64, 64);
    map.generateMipmaps = false;
    const g = new Group();
    g.add(
      new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map })),
      new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map, normalMap: map })),
    );
    expect(texturesOf(g).size).toBe(1);
    expect(textureMegabytes(g)).toBeCloseTo((64 * 64 * 4) / (1024 * 1024));
  });

  it('salinan tekstur dari gambar yang sama = satu unggahan GPU, kecuali parameternya beda (P1B-18b)', () => {
    const map = new DataTexture(new Uint8Array(64 * 64 * 4), 64, 64);
    map.generateMipmaps = false;
    const copy = map.clone();
    const g = new Group();
    g.add(
      new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map })),
      new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: copy })),
    );
    expect(texturesOf(g).size).toBe(2);
    expect(textureMegabytes(g)).toBeCloseTo((64 * 64 * 4) / (1024 * 1024));
    copy.flipY = !map.flipY;
    expect(textureMegabytes(g)).toBeCloseTo((2 * 64 * 64 * 4) / (1024 * 1024));
  });
});
