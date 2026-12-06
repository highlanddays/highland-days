export interface Clock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
}

interface Timer {
  at: number;
  run: () => void;
}

export const browserClock: Clock = {
  now: () => performance.now(),
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
};

export class SwitchClock implements Clock {
  private source: (() => number) | null = null;
  private offset = 0;
  private timers: Timer[] = [];
  private held = false;

  private readonly real: Clock;

  constructor(real: Clock) {
    this.real = real;
  }

  get manual(): boolean {
    return this.source !== null;
  }

  now(): number {
    return this.source ? this.source() + this.offset : this.real.now();
  }

  setTimeout(run: () => void, ms: number): unknown {
    this.timers.push({ at: this.now() + ms, run });
    return this.source
      ? undefined
      : this.real.setTimeout(() => {
          this.flush();
        }, ms);
  }

  hold(on: boolean): void {
    if (on && !this.source) {
      const at = this.now();
      this.follow(() => at);
      this.held = true;
    } else if (!on && this.held) this.follow(null);
  }

  follow(source: (() => number) | null): void {
    this.held = false;
    const now = this.now();
    this.source = source;
    this.offset = source ? now - source() : 0;
    if (source) return;
    for (const t of this.timers)
      this.real.setTimeout(
        () => {
          this.flush();
        },
        Math.max(0, t.at - this.now()),
      );
    this.flush();
  }

  flush(): void {
    const now = this.now();
    const due = this.timers.filter((t) => t.at <= now);
    this.timers = this.timers.filter((t) => t.at > now);
    for (const t of due) t.run();
  }
}

export const uiClock = new SwitchClock(browserClock);
