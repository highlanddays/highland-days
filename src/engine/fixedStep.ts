export class FixedStepper {
  readonly step: number;
  private readonly max: number;
  private acc = 0;

  constructor(step: number, max: number) {
    this.step = step;
    this.max = max;
  }

  advance(dt: number): number {
    if (!(dt > 0)) return 0;
    this.acc += dt;
    const steps = Math.floor(this.acc / this.step + 1e-6);
    this.acc = Math.max(0, this.acc - steps * this.step);
    if (steps <= this.max) return steps;
    this.acc = 0;
    return this.max;
  }

  get alpha(): number {
    return Math.min(1, this.acc / this.step);
  }

  reset(): void {
    this.acc = 0;
  }
}

export class PressLatch<A extends string> {
  private readonly held = new Set<A>();

  note(action: A, pressed: boolean): void {
    if (pressed) this.held.add(action);
  }

  take(action: A): boolean {
    return this.held.delete(action);
  }

  clear(): void {
    this.held.clear();
  }
}
