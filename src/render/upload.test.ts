import { BoxGeometry, DataTexture, Group, Mesh, MeshStandardMaterial, ShaderMaterial, type Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { drain } from '../engine/slicer';
import { texturesOf, uploadSteps } from './upload';

const tex = () => {
  const t = new DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  return t;
};

describe('unggah tekstur bertahap', () => {
  it('mengumpulkan tekstur unik dari material biasa & uniform shader, lalu mengunggah satu per langkah sekali saja', () => {
    const map = tex();
    const normal = tex();
    const flow = tex();
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map, normalMap: normal })));
    root.add(new Mesh(new BoxGeometry(), [new MeshStandardMaterial({ map }), new ShaderMaterial({ uniforms: { flow: { value: flow } } })]));
    expect(new Set(texturesOf(root))).toEqual(new Set([map, normal, flow]));
    const seen: Texture[] = [];
    const steps = uploadSteps({ initTexture: (t) => seen.push(t) }, root);
    let yields = 0;
    while (steps.next().done !== true) yields++;
    expect(yields).toBe(3);
    expect(new Set(seen)).toEqual(new Set([map, normal, flow]));
    expect(texturesOf(root)).toEqual([]);
    expect(drain(uploadSteps({ initTexture: () => undefined }, root))).toBe(0);
  });

  it('tekstur yang datanya belum siap dilewati dulu dan diunggah saat sudah siap', () => {
    const late = new DataTexture(new Uint8Array(4), 1, 1);
    const root = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: late }));
    expect(texturesOf(root)).toEqual([]);
    late.needsUpdate = true;
    expect(texturesOf(root)).toEqual([late]);
  });
});
