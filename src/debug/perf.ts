import { PERF } from '../config/graphics';
import { SessionStats } from './report';

export const PERF_CAUSES = ['area', 'shader', 'other'] as const;
export type PerfCause = (typeof PERF_CAUSES)[number];
export type PerfMark = Exclude<PerfCause, 'other'>;

export interface PerfRules {
  frames: number;
  jankMs: number;
  percentile: number;
}

export interface PerfReading {
  fps: number;
  ms: number;
  p95: number;
  work: number;
  frames: number;
  janks: number;
  worst: number;
  last: PerfCause | null;
  causes: Record<PerfCause, number>;
  events: Record<PerfMark, number>;
}

export const perfRequested = (search: string): boolean => new URLSearchParams(search).get(PERF.param) === '1';

const round1 = (value: number): number => Math.round(value * 10) / 10;

export function percentileOf(sorted: ArrayLike<number>, count: number, p: number): number {
  if (count <= 0) return 0;
  const index = Math.min(count - 1, Math.max(0, Math.ceil(p * count) - 1));
  return sorted[index] ?? 0;
}

export class PerfRecorder {
  readonly session = new SessionStats();
  private readonly rules: PerfRules;
  private readonly gaps: Float64Array;
  private readonly works: Float64Array;
  private readonly scratch: Float64Array;
  private size = 0;
  private head = 0;
  private frames = 0;
  private janks = 0;
  private worst = 0;
  private last: PerfCause | null = null;
  private readonly causes: Record<PerfCause, number> = { area: 0, shader: 0, other: 0 };
  private readonly events: Record<PerfMark, number> = { area: 0, shader: 0 };
  private marked: Record<PerfMark, boolean> = { area: false, shader: false };
  private previous: Record<PerfMark, boolean> = { area: false, shader: false };

  constructor(rules: PerfRules = PERF) {
    this.rules = rules;
    this.gaps = new Float64Array(rules.frames);
    this.works = new Float64Array(rules.frames);
    this.scratch = new Float64Array(rules.frames);
  }

  mark(kind: PerfMark, count = 1): void {
    if (count <= 0) return;
    this.events[kind] += count;
    this.marked[kind] = true;
  }

  push(gapMs: number, workMs: number): void {
    const cause = this.previous.area ? 'area' : this.previous.shader ? 'shader' : 'other';
    const swap = this.previous;
    this.previous = this.marked;
    this.marked = swap;
    this.marked.area = false;
    this.marked.shader = false;
    if (!(gapMs > 0)) return;
    this.gaps[this.head] = gapMs;
    this.works[this.head] = Math.max(0, workMs);
    this.head = (this.head + 1) % this.rules.frames;
    this.size = Math.min(this.rules.frames, this.size + 1);
    this.frames++;
    this.session.add(gapMs, gapMs > this.rules.jankMs ? cause : null);
    if (gapMs <= this.rules.jankMs) return;
    this.janks++;
    this.worst = Math.max(this.worst, gapMs);
    this.causes[cause]++;
    this.last = cause;
  }

  restart(): void {
    this.previous.area = false;
    this.previous.shader = false;
  }

  reset(): void {
    this.restart();
    this.size = 0;
    this.head = 0;
    this.frames = 0;
    this.janks = 0;
    this.worst = 0;
    this.last = null;
    for (const cause of PERF_CAUSES) this.causes[cause] = 0;
  }

  read(): PerfReading {
    let gap = 0;
    let work = 0;
    for (let i = 0; i < this.size; i++) {
      gap += this.gaps[i] ?? 0;
      work += this.works[i] ?? 0;
      this.scratch[i] = this.gaps[i] ?? 0;
    }
    const sorted = this.scratch.subarray(0, this.size).sort();
    const ms = this.size > 0 ? gap / this.size : 0;
    return {
      fps: ms > 0 ? Math.round(1000 / ms) : 0,
      ms: round1(ms),
      p95: round1(percentileOf(sorted, this.size, this.rules.percentile)),
      work: round1(this.size > 0 ? work / this.size : 0),
      frames: this.frames,
      janks: this.janks,
      worst: round1(this.worst),
      last: this.last,
      causes: { ...this.causes },
      events: { ...this.events },
    };
  }
}
