import { Mesh, NoToneMapping, type Material, type Object3D, type Scene, type WebGLRenderer } from 'three';

export interface PixelStats {
  mean: number;
  black: number;
}

export interface Variant {
  name: string;
  apply: () => () => void;
}

export interface DiagRow extends PixelStats {
  name: string;
}

export const DIAG = { blackBelow: 3, settleMs: 2000, pollMs: 250, step: 4, renders: 2 } as const;

export function pixelStats(rgba: Uint8Array, step: number = DIAG.step): PixelStats {
  let sum = 0;
  let dark = 0;
  let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4 * step) {
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (r < DIAG.blackBelow && g < DIAG.blackBelow && b < DIAG.blackBelow) dark++;
    n++;
  }
  return n === 0 ? { mean: 0, black: 1 } : { mean: sum / n, black: dark / n };
}

export const formatRow = (r: DiagRow): string =>
  `${r.name.padEnd(16)} terang ${r.mean.toFixed(1).padStart(6)}  hitam ${(r.black * 100).toFixed(0).padStart(3)}%`;

function touchMaterials(scene: Scene): void {
  scene.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    const mat = n.material as Material | Material[];
    const list = Array.isArray(mat) ? mat : [mat];
    for (const m of list) m.needsUpdate = true;
  });
}

const hide = (nodes: Object3D[]): (() => void) => {
  const was = nodes.map((n) => n.visible);
  for (const n of nodes) n.visible = false;
  return () => {
    nodes.forEach((n, i) => (n.visible = was[i] ?? true));
  };
};

const named = (scene: Scene, test: (name: string) => boolean): Object3D[] => {
  const out: Object3D[] = [];
  scene.traverse((n) => {
    if (test(n.name)) out.push(n);
  });
  return out;
};

export function variants(scene: Scene, renderer: WebGLRenderer, fx: { get: () => boolean; set: (on: boolean) => void }): Variant[] {
  return [
    { name: 'normal', apply: () => () => undefined },
    {
      name: 'tanpa efek',
      apply: () => {
        const was = fx.get();
        fx.set(false);
        return () => {
          fx.set(was);
        };
      },
    },
    {
      name: 'tanpa tonemap',
      apply: () => {
        const was = renderer.toneMapping;
        renderer.toneMapping = NoToneMapping;
        touchMaterials(scene);
        return () => {
          renderer.toneMapping = was;
          touchMaterials(scene);
        };
      },
    },
    {
      name: 'tanpa pantulan',
      apply: () => {
        const was = scene.environment;
        scene.environment = null;
        touchMaterials(scene);
        return () => {
          scene.environment = was;
          touchMaterials(scene);
        };
      },
    },
    { name: 'tanpa langit', apply: () => hide(named(scene, (n) => n === 'sky')) },
    {
      name: 'tanpa kabut',
      apply: () => {
        const was = scene.fog;
        scene.fog = null;
        touchMaterials(scene);
        return () => {
          scene.fog = was;
          touchMaterials(scene);
        };
      },
    },
    {
      name: 'tanpa bayangan',
      apply: () => {
        const was = renderer.shadowMap.enabled;
        renderer.shadowMap.enabled = false;
        touchMaterials(scene);
        return () => {
          renderer.shadowMap.enabled = was;
          touchMaterials(scene);
        };
      },
    },
    { name: 'tanpa air', apply: () => hide(named(scene, (n) => n.startsWith('water'))) },
  ];
}

export function gpuInfo(renderer: WebGLRenderer): string[] {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const high = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  const medium = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT);
  return [
    `GPU: ${name}`,
    `presisi fragmen: highp ${String(high?.precision ?? 0)} bit, mediump ${String(medium?.precision ?? 0)} bit`,
    `presisi three: ${renderer.capabilities.precision}`,
  ];
}

const fenced = (gl: WebGL2RenderingContext, sync: WebGLSync): Promise<void> =>
  new Promise((resolve) => {
    const poll = () => {
      const state = gl.clientWaitSync(sync, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED) setTimeout(poll, 4);
      else resolve();
    };
    gl.flush();
    poll();
  });

export async function readCanvas(renderer: WebGLRenderer): Promise<Uint8Array> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  const out = new Uint8Array(w * h * 4);
  renderer.setRenderTarget(null);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, out.byteLength, gl.STREAM_READ);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (sync) {
    await fenced(gl, sync);
    gl.deleteSync(sync);
  }
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.deleteBuffer(buffer);
  return out;
}

export interface DiagEngine {
  readonly renderer: WebGLRenderer;
  readonly world: { scene: Scene } | null;
  fx: boolean;
  whenFxReady(): Promise<void>;
  renderNow(): void;
  sleep(): void;
  wake(): void;
}

const hasSky = (scene: Scene): boolean => named(scene, (n) => n === 'sky').length > 0;

export async function diagnose(engine: DiagEngine): Promise<string[]> {
  const world = engine.world;
  if (!world) return ['dunia belum siap'];
  const { renderer } = engine;
  const lines = [...gpuInfo(renderer), ''];
  engine.sleep();
  try {
    for (const v of variants(world.scene, renderer, { get: () => engine.fx, set: (on) => (engine.fx = on) })) {
      const undo = v.apply();
      await engine.whenFxReady();
      for (let i = 0; i < DIAG.renders; i++) engine.renderNow();
      const pixels = readCanvas(renderer);
      undo();
      lines.push(formatRow({ name: v.name, ...pixelStats(await pixels) }));
      await engine.whenFxReady();
    }
  } finally {
    engine.wake();
  }
  return lines;
}

export function scheduleDiagnosis(engine: DiagEngine, ready: () => boolean, show: (lines: string[]) => void): void {
  let since = -1;
  const timer = setInterval(() => {
    const world = engine.world;
    if (!ready() || !world || !hasSky(world.scene)) return;
    if (since < 0) since = performance.now();
    if (performance.now() - since < DIAG.settleMs) return;
    clearInterval(timer);
    void diagnose(engine).then(show, (error: unknown) => {
      show([`diagnosa gagal: ${error instanceof Error ? error.message : String(error)}`]);
    });
  }, DIAG.pollMs);
}
