import {
  BoxGeometry,
  BufferAttribute,
  DoubleSide,
  FrontSide,
  Group,
  LOD,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  SkinnedMesh,
  Texture,
  type Material,
} from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStatic, SHADOW_LAYER, shadowProxy } from './merge';

const meshes = (g: Group): Mesh[] => {
  const out: Mesh[] = [];
  g.traverse((n) => {
    if (n instanceof Mesh) out.push(n as Mesh);
  });
  return out;
};
const vertices = (g: Group) => meshes(g).reduce((n, m) => n + m.geometry.getAttribute('position').count, 0);

describe('penggabungan geometri statis (ADR-030: kurangi draw call)', () => {
  it('banyak mesh bermaterial sama jadi satu mesh, jumlah titik tetap', () => {
    const red = new MeshLambertMaterial({ color: '#ff0000' });
    const g = new Group();
    for (let i = 0; i < 5; i++) {
      const m = new Mesh(new BoxGeometry(1, 1, 1), red);
      m.position.x = i * 2;
      g.add(m);
    }
    const before = vertices(g);
    expect(mergeStatic(g)).toBe(1);
    expect(meshes(g)).toHaveLength(1);
    expect(vertices(g)).toBe(before * (36 / 24));
  });

  it('posisi & putaran ikut terpanggang (bounding box merentang semua kotak)', () => {
    const mat = new MeshLambertMaterial();
    const g = new Group();
    const inner = new Group();
    inner.position.set(10, 0, 0);
    inner.add(new Mesh(new BoxGeometry(1, 1, 1), mat));
    g.add(new Mesh(new BoxGeometry(1, 1, 1), mat), inner);
    mergeStatic(g);
    const [m] = meshes(g);
    m?.geometry.computeBoundingBox();
    expect(m?.geometry.boundingBox?.max.x).toBeCloseTo(10.5);
    expect(m?.geometry.boundingBox?.min.x).toBeCloseTo(-0.5);
  });

  it('tiap tingkat LOD digabung sendiri-sendiri, tidak dicampur dengan tingkat lain', () => {
    const mat = new MeshLambertMaterial();
    const lod = new LOD();
    for (const [i, far] of [0, 30, 60].entries()) {
      const level = new Group();
      level.add(new Mesh(new BoxGeometry(), mat), new Mesh(new BoxGeometry(), mat));
      level.name = `level${String(i)}`;
      lod.addLevel(level, far);
    }
    const g = new Group();
    g.add(lod);
    expect(mergeStatic(g)).toBe(3);
    expect(lod.levels.map((l) => l.object.children.filter((c) => c instanceof Mesh).length)).toEqual([1, 1, 1]);
    expect(lod.parent).toBe(g);
  });

  it('beda warna saja dipanggang ke warna verteks lalu disatukan; sifat lain yang beda tetap terpisah (P1B-11b)', () => {
    const g = new Group();
    g.add(
      new Mesh(new BoxGeometry(), new MeshLambertMaterial({ color: '#00ff00' })),
      new Mesh(new BoxGeometry(), new MeshLambertMaterial({ color: '#00ff00' })),
      new Mesh(new BoxGeometry(), new MeshLambertMaterial({ color: '#0000ff' })),
      new Mesh(new BoxGeometry(), new MeshLambertMaterial({ color: '#0000ff', flatShading: true })),
    );
    expect(mergeStatic(g)).toBe(2);
    const smooth = meshes(g).find((m) => !(m.material as MeshLambertMaterial).flatShading);
    const material = smooth?.material as MeshLambertMaterial;
    expect(material.vertexColors).toBe(true);
    expect(material.color.getHexString()).toBe('ffffff');
    const colors = smooth?.geometry.getAttribute('color');
    const seen = new Set(Array.from({ length: colors?.count ?? 0 }, (_, i) => `${String(colors?.getY(i))},${String(colors?.getZ(i))}`));
    expect([...seen].sort()).toEqual(['0,1', '1,0']);
  });

  it('warna verteks bawaan dikalikan warna material; diabaikan kalau material tidak memakainya', () => {
    const tinted = new BoxGeometry();
    tinted.setAttribute('color', new BufferAttribute(new Float32Array(tinted.getAttribute('position').count * 3).fill(0.5), 3));
    const ignored = tinted.clone();
    const g = new Group();
    g.add(
      new Mesh(tinted, new MeshLambertMaterial({ color: '#ff0000', vertexColors: true })),
      new Mesh(ignored, new MeshLambertMaterial({ color: '#ff0000' })),
    );
    expect(mergeStatic(g)).toBe(1);
    const colors = meshes(g)[0]?.geometry.getAttribute('color');
    const reds = new Set(Array.from({ length: colors?.count ?? 0 }, (_, i) => colors?.getX(i)));
    expect([...reds].sort()).toEqual([0.5, 1]);
  });

  it('kotak multi-material dipecah per material lalu digabung dengan kotak lain', () => {
    const a = new MeshLambertMaterial({ color: '#111111' });
    const b = new MeshLambertMaterial({ color: '#222222' });
    const g = new Group();
    g.add(new Mesh(new BoxGeometry(), [a, a, b, b, a, a]), new Mesh(new BoxGeometry(), [b, b, b, b, b, b]));
    expect(mergeStatic(g)).toBe(1);
    expect(vertices(g)).toBe(72);
  });

  it('tekstur sama dengan ulangan berbeda digabung; ulangan dipanggang ke UV', () => {
    const base = new Texture();
    const t1 = base.clone();
    t1.repeat.set(4, 2);
    const t2 = base.clone();
    const g = new Group();
    g.add(
      new Mesh(new BoxGeometry(), new MeshLambertMaterial({ map: t1 })),
      new Mesh(new BoxGeometry(), new MeshLambertMaterial({ map: t2 })),
    );
    expect(mergeStatic(g)).toBe(1);
    const [m] = meshes(g);
    const uv = m?.geometry.getAttribute('uv');
    const us = Array.from({ length: uv?.count ?? 0 }, (_, i) => uv?.getX(i) ?? 0);
    expect(Math.max(...us)).toBeCloseTo(4);
    expect((m?.material as MeshLambertMaterial).map?.repeat.x).toBe(1);
  });

  it('material PBR: normal & roughness map ikut disatukan & diulang lewat UV yang sama', () => {
    const [albedo, normal, rough] = [new Texture(), new Texture(), new Texture()];
    const pbr = (rx: number) => {
      const r = (t: Texture) => {
        const c = t.clone();
        c.repeat.set(rx, rx);
        return c;
      };
      return new MeshStandardMaterial({ map: r(albedo), normalMap: r(normal), roughnessMap: r(rough) });
    };
    const g = new Group();
    g.add(new Mesh(new BoxGeometry(), pbr(3)), new Mesh(new BoxGeometry(), pbr(1)));
    expect(mergeStatic(g)).toBe(1);
    const mat = meshes(g)[0]?.material as MeshStandardMaterial;
    expect(mat.normalMap?.repeat.x).toBe(1);
    expect(mat.roughnessMap?.repeat.x).toBe(1);
    expect(mat.normalMap?.source.uuid).toBe(normal.source.uuid);
  });

  it('normal map berbeda tidak digabung', () => {
    const g = new Group();
    const albedo = new Texture();
    g.add(
      new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: albedo, normalMap: new Texture() })),
      new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: albedo, normalMap: new Texture() })),
    );
    expect(mergeStatic(g)).toBe(2);
  });

  it('mesh dinamis, skinned & bayangan berbeda tidak dicampur', () => {
    const mat = new MeshLambertMaterial();
    const g = new Group();
    const moving = new Mesh(new BoxGeometry(), mat);
    moving.userData.dynamic = true;
    const skinned = new SkinnedMesh(new BoxGeometry(), mat);
    const shadowed = new Mesh(new BoxGeometry(), mat);
    shadowed.castShadow = true;
    g.add(moving, skinned, shadowed, new Mesh(new BoxGeometry(), mat), new Mesh(new BoxGeometry(), mat));
    expect(mergeStatic(g)).toBe(2);
    expect(meshes(g)).toContain(moving);
    expect(meshes(g)).toContain(skinned);
  });
});

describe('proksi bayangan per sel (P1B-11a)', () => {
  const merged = (material: MeshStandardMaterial, x: number, cast = true) => {
    const m = new Mesh(new BoxGeometry(1, 1, 1), material);
    m.name = 'merged';
    m.position.set(x, 0, 16);
    m.castShadow = cast;
    return m;
  };
  const proxies = (g: Group) => meshes(g).filter((m) => m.name === 'shadow-proxy');

  it('semua mesh gabungan buram jadi satu proksi per sel di layer bayangan; aslinya berhenti membuat bayangan', () => {
    const g = new Group();
    const a = merged(new MeshStandardMaterial({ color: '#ff0000' }), 1);
    const b = merged(new MeshStandardMaterial({ color: '#00ff00' }), 5);
    g.add(a, b);
    expect(shadowProxy(g, 32)).toBe(1);
    const [p] = proxies(g);
    expect(p?.layers.mask).toBe(1 << SHADOW_LAYER);
    expect(p?.castShadow).toBe(true);
    expect(p?.geometry.getAttribute('position').count).toBe(72);
    expect([a.castShadow, b.castShadow]).toEqual([false, false]);
  });

  it('dipecah per sel supaya culling bayangan tetap tepat', () => {
    const g = new Group();
    const mat = new MeshStandardMaterial();
    g.add(merged(mat, 1), merged(mat, 40), merged(mat, -5));
    expect(shadowProxy(g, 32)).toBe(3);
  });

  it('sisi material dipisah; daun ber-alphaTest, transparan, bukan pembuat bayangan & isi LOD tidak disentuh', () => {
    const g = new Group();
    const double = merged(new MeshStandardMaterial({ side: DoubleSide }), 2);
    const leaf = merged(new MeshStandardMaterial({ alphaTest: 0.5 }), 3);
    const glass = merged(new MeshStandardMaterial({ transparent: true, opacity: 0.5 }), 4);
    const off = merged(new MeshStandardMaterial(), 5, false);
    const lod = new LOD();
    const inLod = merged(new MeshStandardMaterial(), 6);
    lod.addLevel(inLod, 0);
    g.add(merged(new MeshStandardMaterial(), 1), double, leaf, glass, off, lod);
    expect(shadowProxy(g, 32)).toBe(2);
    expect(
      proxies(g)
        .map((p) => (p.material as Material).side)
        .sort(),
    ).toEqual([FrontSide, DoubleSide].sort());
    expect([leaf.castShadow, glass.castShadow, inLod.castShadow, off.castShadow]).toEqual([true, true, true, false]);
  });
});
