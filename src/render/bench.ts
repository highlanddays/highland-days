import { BENCH, type Tier } from '../config/graphics';
import { logger } from '../core/logger';

export interface BenchResult {
  gpu: string;
  gpuMs: number;
  cpuMs: number;
  v: number;
}

const RANK: Record<Tier, number> = { low: 0, balanced: 1, high: 2 };

export const lowerTier = (a: Tier, b: Tier): Tier => (RANK[a] <= RANK[b] ? a : b);

export const weakGpu = (name: string): boolean => BENCH.weakGpu.some((p) => new RegExp(p, 'i').test(name));

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

export function benchTier(r: Pick<BenchResult, 'gpu' | 'gpuMs' | 'cpuMs'>): Tier {
  if (weakGpu(r.gpu) || r.gpuMs > BENCH.gpuMs.low || r.cpuMs > BENCH.cpuMs.low) return 'low';
  if (r.gpuMs > BENCH.gpuMs.balanced || r.cpuMs > BENCH.cpuMs.balanced) return 'balanced';
  return 'high';
}

export function parseBench(raw: string | null, gpu: string): BenchResult | null {
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw) as Partial<BenchResult> | null;
    if (data?.v !== BENCH.version || data.gpu !== gpu) return null;
    const { gpuMs, cpuMs } = data;
    if (typeof gpuMs !== 'number' || typeof cpuMs !== 'number' || !(gpuMs >= 0) || !(cpuMs >= 0)) return null;
    return { gpu, gpuMs, cpuMs, v: BENCH.version };
  } catch {
    return null;
  }
}

export function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = (size: number, iterations: number) => `#version 300 es
precision highp float;
uniform float seed;
out vec4 color;
void main() {
  vec3 a = vec3(gl_FragCoord.xy / ${size.toFixed(1)}, seed);
  for (int i = 0; i < ${String(iterations)}; i++) {
    a = fract(sin(a.yzx * 12.9898 + a.zxy * 78.233 + float(i)) * 43758.5453);
    a = normalize(a + 0.1) * 0.5 + a * 0.5;
  }
  color = vec4(a, 1.0);
}`;

function gpuMs(): number | null {
  const { size, iterations, warm, runs } = BENCH.gpu;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  try {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, fragment(size, iterations)],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null;
    gl.useProgram(program);
    const seed = gl.getUniformLocation(program, 'seed');
    const pixel = new Uint8Array(4);
    const draw = (k: number) => {
      gl.uniform1f(seed, k / 100);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    };
    for (let k = 0; k < warm; k++) draw(k);
    const times: number[] = [];
    for (let k = 0; k < runs; k++) {
      const start = performance.now();
      draw(warm + k);
      times.push(performance.now() - start);
    }
    return median(times);
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function cpuMs(): number {
  const { loop, slots, runs } = BENCH.cpu;
  const times: number[] = [];
  const cells = new Float64Array(slots);
  let sink = 0;
  for (let r = 0; r < runs; r++) {
    const start = performance.now();
    for (let i = 0; i < loop; i++) {
      const j = i % slots;
      cells[j] = Math.sin((cells[j] ?? 0) + i * 0.001) * Math.sqrt(i + 1);
      sink += cells[j] ?? 0;
    }
    times.push(performance.now() - start);
  }
  cells[0] = sink;
  return median(times);
}

export function measureBench(gpu: string): BenchResult | null {
  try {
    const gpuTime = gpuMs();
    if (gpuTime === null) return null;
    return { gpu, gpuMs: Math.round(gpuTime * 100) / 100, cpuMs: Math.round(cpuMs() * 10) / 10, v: BENCH.version };
  } catch (error) {
    logger.info('tes kecepatan grafis gagal', error);
    return null;
  }
}
