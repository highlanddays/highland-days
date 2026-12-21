import { PERF } from '../config/graphics';
import { SessionStats } from './report';

export const PERF_MARKS = ['area', 'shader', 'chunk', 'upload'] as const;
export type PerfMark = (typeof PERF_MARKS)[number];
export const PERF_CAUSES = [...PERF_MARKS, 'gpu', 'other'] as const;
export type PerfCause = (typeof PERF_CAUSES)[number];

export interface PerfRules {
  frames: number;
  jankMs: number;
  jankFrames: number;
  percentile: number;
  tail: number;
  gpuShare: number;
}

export interface PerfReading {
  fps: number;
  ms: number;
  p95: number;
  p99: number;
  work: number;
  frames: number;
  janks: number;
  jankMs: number;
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

export function frameGap(now: number, last: number, restarted: number): { gap: number; last: number } {
  if (now <= restarted) return { gap: 0, last: 0 };
  return { gap: last === 0 ? 0 : now - last, last: now };
}

export const jankThreshold = (targetFps: number, rules: Pick<PerfRules, 'jankMs' | 'jankFrames'> = PERF): number =>
  targetFps > 0 ? Math.max(rules.jankMs, Math.round((rules.jankFrames * 1000) / targetFps)) : rules.jankMs;

export function jankCause(marks: Readonly<Record<PerfMark, boolean>>, work: number, gap: number, gpuShare: number): PerfCause {
  for (const mark of PERF_MARKS) if (marks[mark]) return mark;
  return work < gap * gpuShare ? 'gpu' : 'other';
}

const zeros = <K extends string>(keys: readonly K[]): Record<K, number> => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
const flags = (): Record<PerfMark, boolean> => ({ area: false, shader: false, chunk: false, upload: false });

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
  private jankMs: number;
  private lastWork = 0;
  private last: PerfCause | null = null;
  private readonly causes: Record<PerfCause, number> = zeros(PERF_CAUSES);
  private readonly events: Record<PerfMark, number> = zeros(PERF_MARKS);
  private marked = flags();
  private previous = flags();

  constructor(rules: PerfRules = PERF) {
    this.rules = rules;
    this.jankMs = rules.jankMs;
    this.gaps = new Float64Array(rules.frames);
    this.works = new Float64Array(rules.frames);
    this.scratch = new Float64Array(rules.frames);
  }

  get threshold(): number {
    return this.jankMs;
  }

  setTarget(fps: number): void {
    this.jankMs = jankThreshold(fps, this.rules);
  }

  mark(kind: PerfMark, count = 1): void {
    if (count <= 0) return;
    this.events[kind] += count;
    this.marked[kind] = true;
  }

  push(gapMs: number, workMs: number): void {
    const cause = jankCause(this.previous, this.lastWork, gapMs, this.rules.gpuShare);
    const swap = this.previous;
    this.previous = this.marked;
    this.marked = swap;
    for (const mark of PERF_MARKS) this.marked[mark] = false;
    this.lastWork = Math.max(0, workMs);
    if (!(gapMs > 0)) return;
    this.gaps[this.head] = gapMs;
    this.works[this.head] = this.lastWork;
    this.head = (this.head + 1) % this.rules.frames;
    this.size = Math.min(this.rules.frames, this.size + 1);
    this.frames++;
    const jank = gapMs > this.jankMs;
    this.session.add(gapMs, jank ? cause : null);
    if (!jank) return;
    this.janks++;
    this.worst = Math.max(this.worst, gapMs);
    this.causes[cause]++;
    this.last = cause;
  }

  restart(): void {
    for (const mark of PERF_MARKS) this.previous[mark] = false;
    this.lastWork = 0;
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
      p99: round1(percentileOf(sorted, this.size, this.rules.tail)),
      work: round1(this.size > 0 ? work / this.size : 0),
      frames: this.frames,
      janks: this.janks,
      jankMs: this.jankMs,
      worst: round1(this.worst),
      last: this.last,
      causes: { ...this.causes },
      events: { ...this.events },
    };
  }
}
