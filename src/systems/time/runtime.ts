import type { GameRuntime } from '../../core/runtime';
import type { Clock } from '../../core/state';
import { SharedClock, msUntilUiTick } from './logic';

export interface ClockTimers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const browserTimers: ClockTimers = {
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => {
    window.clearTimeout(handle as number);
  },
};

export class WorldClock {
  readonly shared: SharedClock;
  private frozen: number | null = null;
  private timer: unknown = null;
  private readonly runtime: GameRuntime;
  private readonly timers: ClockTimers;
  private readonly deviceNow: () => number;

  constructor(runtime: GameRuntime, timers: ClockTimers = browserTimers, deviceNow: () => number = Date.now) {
    this.runtime = runtime;
    this.timers = timers;
    this.deviceNow = deviceNow;
    this.shared = new SharedClock(() => this.frozen ?? this.deviceNow());
  }

  start(): void {
    this.stop();
    this.sync(true);
    this.schedule();
  }

  stop(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }

  sync(quiet = false): void {
    const nowMs = this.shared.nowMs();
    this.runtime.dispatch({ type: 'world/syncClock', nowMs, quiet });
    this.runtime.dispatch({ type: 'world/dayTick', nowMs });
    this.runtime.dispatch({ type: 'player/settleNeeds', nowMs });
  }

  freeze(nowMs: number | null): void {
    this.frozen = nowMs === null ? null : nowMs - this.shared.offset;
    this.sync(true);
  }

  private schedule(): void {
    this.timer = this.timers.setTimeout(
      () => {
        this.sync();
        this.schedule();
      },
      msUntilUiTick(this.shared.nowMs()) + 1,
    );
  }
}

export const sameClock = (a: Clock | null, b: Clock): boolean =>
  a !== null && a.day === b.day && a.season === b.season && a.year === b.year && a.minute === b.minute;
