export type Steps<T> = Generator<void, T, void>;

export function drain<T>(steps: Steps<T>): T {
  let r = steps.next();
  while (r.done !== true) r = steps.next();
  return r.value;
}

export interface SlicerClock {
  now(): number;
  later(run: () => void, ms: number): unknown;
}

export interface SliceRules {
  budgetMs: number;
  idleMs: number;
}

export interface SliceStats {
  jobs: number;
  steps: number;
  done: number;
  longest: number;
  pending: number;
  rushed: number;
}

interface Job {
  steps: Steps<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

export class FrameSlicer {
  private readonly clock: SlicerClock;
  private readonly rules: SliceRules;
  private readonly jobs: Job[] = [];
  private ticked = false;
  private waiting = false;
  private total = 0;
  private steps = 0;
  private done = 0;
  private longest = 0;
  private rushed = 0;

  constructor(clock: SlicerClock, rules: SliceRules) {
    this.clock = clock;
    this.rules = rules;
  }

  get pending(): number {
    return this.jobs.length;
  }

  add<T>(steps: Steps<T>): Promise<T> {
    this.total++;
    const job = new Promise<T>((resolve, reject) => {
      this.jobs.push({ steps, resolve: resolve as (value: unknown) => void, reject });
    });
    this.watch();
    return job;
  }

  run(budgetMs: number = this.rules.budgetMs): number {
    this.ticked = true;
    return this.work(budgetMs);
  }

  flush(): void {
    if (this.jobs.length > 0) this.rushed++;
    while (this.jobs.length > 0) this.work(Infinity);
  }

  stats(): SliceStats {
    return {
      jobs: this.total,
      steps: this.steps,
      done: this.done,
      longest: Math.round(this.longest * 10) / 10,
      pending: this.jobs.length,
      rushed: this.rushed,
    };
  }

  resetStats(): void {
    this.total = this.jobs.length;
    this.steps = 0;
    this.done = 0;
    this.longest = 0;
    this.rushed = 0;
  }

  private work(budgetMs: number): number {
    const start = this.clock.now();
    let used = 0;
    while (this.jobs.length > 0) {
      const job = this.jobs[0];
      if (!job) break;
      const before = this.clock.now();
      let finished = false;
      try {
        const r = job.steps.next();
        if (r.done === true) {
          finished = true;
          job.resolve(r.value);
        }
      } catch (error) {
        finished = true;
        job.reject(error);
      }
      const after = this.clock.now();
      this.steps++;
      this.longest = Math.max(this.longest, after - before);
      if (finished) {
        this.jobs.shift();
        this.done++;
      }
      used = after - start;
      if (used >= budgetMs) break;
    }
    return used;
  }

  private watch(): void {
    if (this.waiting) return;
    this.waiting = true;
    this.ticked = false;
    this.clock.later(() => {
      this.waiting = false;
      if (this.jobs.length === 0) return;
      if (!this.ticked) this.work(this.rules.budgetMs);
      this.watch();
    }, this.rules.idleMs);
  }
}
