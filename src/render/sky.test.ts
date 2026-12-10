import type { Vector3 } from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { describe, expect, it } from 'vitest';
import { PhysicalSky, patchSkyShader } from './sky';

describe('langit fisik', () => {
  it('shader Sky three ditambal: palet malam dicampur menurut cahaya siang', () => {
    const source = (Sky.SkyShader as { fragmentShader: string }).fragmentShader;
    const out = patchSkyShader(source);
    expect(out).toContain('uniform float dayWeight;');
    expect(out).toContain('vec3 day = dayWeight > 0.0 ? texColor * skyGain : night;');
    expect(out).toContain('dayWeight > 0.0 ? mix( night, day, dayWeight ) : night');
    expect(out).not.toContain('gl_FragColor = vec4( texColor, 1.0 );');
    expect(() => patchSkyShader('void main() {}')).toThrow();
  });

  it('langit tampil & langit pemetaan lingkungan berbagi seragam, kecuali piringan matahari', () => {
    const sky = new PhysicalSky(90);
    const a = sky.mesh.material.uniforms;
    const b = sky.probe.material.uniforms;
    expect(sky.mesh.name).toBe('sky');
    expect(sky.mesh.scale.x).toBe(90);
    expect(a.sunPosition).toBe(b.sunPosition);
    expect(a.showSunDisc?.value).toBe(1);
    expect(b.showSunDisc?.value).toBe(0);
    sky.setTime(12);
    expect(b.time?.value).toBe(12);
    expect((a.sunPosition?.value as Vector3).y).toBe(1);
    sky.dispose();
  });
});
