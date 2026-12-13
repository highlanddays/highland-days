import { describe, expect, it } from 'vitest';
import { glbInfo } from '../scripts/lib/glb';
import { REQUIRED_BONES, VRM_LICENSE, addHumanoid, humanBones, type HumanoidMeta } from '../scripts/models/humanoid';

const META: HumanoidMeta = {
  name: 'Uji',
  authors: ['Highland Days'],
  otherLicenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  creditNotation: 'required',
};

function glb(nodes: string[], bin: number[] = [1, 2, 3, 4, 5]): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' }, nodes: nodes.map((name) => ({ name })) }));
  const jsonLength = (text.length + 3) & ~3;
  const binLength = (bin.length + 3) & ~3;
  const out = new Uint8Array(28 + jsonLength + binLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(text, 20);
  view.setUint32(20 + jsonLength, binLength, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true);
  out.set(bin, 28 + jsonLength);
  return out;
}

describe('peta tulang VRM 1.0 untuk maskot (P1B-08a1)', () => {
  const nodes = ['Armature', ...REQUIRED_BONES, 'chest', 'Body'];

  it('menandai node bertulang dengan nama VRM dan menambah VRMC_vrm + meta kredit', () => {
    const out = addHumanoid(glb(nodes), META, [...REQUIRED_BONES, 'chest', 'neck']);
    const bones = humanBones(out);
    expect(bones.hips).toBe(nodes.indexOf('hips'));
    expect(bones.chest).toBe(nodes.indexOf('chest'));
    expect(bones.neck).toBeUndefined();
    expect(Object.keys(bones)).toHaveLength(REQUIRED_BONES.length + 1);
    const info = glbInfo(out);
    expect(info.extensionsUsed).toContain('VRMC_vrm');
    expect(info.nodes).toEqual(nodes);
    const json = JSON.parse(new TextDecoder().decode(out.subarray(20, 20 + new DataView(out.buffer).getUint32(12, true)))) as {
      extensions: { VRMC_vrm: { specVersion: string; meta: HumanoidMeta & { licenseUrl: string } } };
    };
    expect(json.extensions.VRMC_vrm.specVersion).toBe('1.0');
    expect(json.extensions.VRMC_vrm.meta).toMatchObject({ ...META, licenseUrl: VRM_LICENSE });
  });

  it('isi biner GLB tetap utuh dan panjang file kelipatan 4', () => {
    const out = addHumanoid(glb(nodes, [9, 8, 7, 6, 5, 4, 3]), META, REQUIRED_BONES);
    expect(out.length % 4).toBe(0);
    expect(new DataView(out.buffer).getUint32(8, true)).toBe(out.length);
    expect([...out.subarray(out.length - 8, out.length - 1)]).toEqual([9, 8, 7, 6, 5, 4, 3]);
  });

  it('menolak model yang tulang wajibnya kurang', () => {
    expect(() => addHumanoid(glb(nodes.filter((n) => n !== 'leftFoot')), META, REQUIRED_BONES)).toThrow(/leftFoot/);
  });

  it('tidak dobel menambah nama ekstensi saat dijalankan ulang', () => {
    const twice = addHumanoid(addHumanoid(glb(nodes), META, REQUIRED_BONES), META, REQUIRED_BONES);
    expect(glbInfo(twice).extensionsUsed.filter((e) => e === 'VRMC_vrm')).toHaveLength(1);
  });
});
