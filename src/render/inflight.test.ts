import { describe, expect, it } from 'vitest';
import { FramesInFlight, type FenceGl } from './inflight';

function fakeGl() {
  const done = new Set<WebGLSync>();
  const live = new Set<WebGLSync>();
  const gl: FenceGl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    SYNC_STATUS: 2,
    SIGNALED: 3,
    fenceSync: () => {
      const f = {} as WebGLSync;
      live.add(f);
      return f;
    },
    getSyncParameter: (f) => (done.has(f) ? 3 : 4),
    deleteSync: (f) => {
      if (f) live.delete(f);
    },
  };
  return {
    gl,
    live,
    finish: () => {
      for (const f of live) done.add(f);
    },
  };
}

describe('batas frame di antrean GPU', () => {
  it('menahan frame baru hanya saat GPU tertinggal sebanyak batas', () => {
    const { gl, finish } = fakeGl();
    const q = new FramesInFlight(gl, 3);
    for (let i = 0; i < 3; i++) {
      expect(q.busy()).toBe(false);
      q.submitted();
    }
    expect(q.busy()).toBe(true);
    finish();
    expect(q.busy()).toBe(false);
    expect(q.pending).toBe(0);
  });

  it('GPU cepat (fence selesai tiap frame) tidak pernah ditahan & fence dibersihkan', () => {
    const { gl, live, finish } = fakeGl();
    const q = new FramesInFlight(gl, 3);
    for (let i = 0; i < 100; i++) {
      expect(q.busy()).toBe(false);
      q.submitted();
      finish();
    }
    q.busy();
    expect(live.size).toBe(0);
  });

  it('batas 0 mematikan pembatasan', () => {
    const { gl, live } = fakeGl();
    const q = new FramesInFlight(gl, 0);
    for (let i = 0; i < 10; i++) q.submitted();
    expect(q.busy()).toBe(false);
    expect(live.size).toBe(0);
  });
});
