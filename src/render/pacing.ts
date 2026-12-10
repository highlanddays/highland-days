export function frameStride(periodMs: number, targetFps: number): number {
  if (!(targetFps > 0) || !(periodMs > 0)) return 1;
  return Math.max(1, Math.floor(1000 / periodMs / targetFps + 0.25));
}

export class FramePacer {
  readonly targetFps: number;
  private readonly window: number;
  private readonly deltas: number[] = [];
  private last = 0;
  private tick = 0;
  stride = 1;

  constructor(targetFps: number, window = 30) {
    this.targetFps = targetFps;
    this.window = window;
  }

  shouldRender(now: number): boolean {
    if (!(this.targetFps > 0)) return true;
    const delta = now - this.last;
    this.last = now;
    if (delta > 0 && delta < 100) {
      this.deltas.push(delta);
      if (this.deltas.length > this.window) this.deltas.shift();
      if (this.deltas.length >= Math.min(10, this.window)) {
        const sorted = [...this.deltas].sort((a, b) => a - b);
        this.stride = frameStride(sorted[Math.floor(sorted.length / 2)] ?? 0, this.targetFps);
      }
    }
    this.tick = (this.tick + 1) % this.stride;
    return this.tick === 0;
  }
}
