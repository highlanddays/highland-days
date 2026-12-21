import { PERF, PERF_REPORT } from '../config/graphics';
import type { Tier } from '../config/graphics';
import { PERF_CAUSES, type PerfCause } from './perf';

const emptyCauses = (): Record<PerfCause, number> => ({ area: 0, shader: 0, chunk: 0, upload: 0, gpu: 0, other: 0 });

export interface SessionSummary {
  seconds: number;
  frames: number;
  fps: number;
  p95: number;
  p99: number;
  worst: number;
  janks: number;
  causes: Record<PerfCause, number>;
}

export interface ReportContext {
  build: string;
  area: string;
  tier: Tier;
  relief: number;
  fpsCap: number;
  jankMs: number;
  gpu: string;
  touch: boolean;
  width: number;
  height: number;
  ratio: number;
}

export interface PerfReportRow {
  build: string;
  area: string;
  tier: Tier;
  relief: number;
  fps_cap: number;
  jank_ms: number;
  gpu: string;
  touch: boolean;
  screen: string;
  seconds: number;
  frames: number;
  fps: number;
  p95: number;
  p99: number;
  worst: number;
  janks: number;
  jank_area: number;
  jank_shader: number;
  jank_chunk: number;
  jank_upload: number;
  jank_gpu: number;
  jank_other: number;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

export class SessionStats {
  private readonly bins: Uint32Array;
  private frames = 0;
  private total = 0;
  private janks = 0;
  private worst = 0;
  private readonly causes: Record<PerfCause, number> = emptyCauses();

  constructor(maxBinMs: number = PERF_REPORT.maxBinMs) {
    this.bins = new Uint32Array(maxBinMs + 1);
  }

  add(gapMs: number, jank: PerfCause | null): void {
    if (!(gapMs > 0)) return;
    this.frames++;
    this.total += gapMs;
    this.worst = Math.max(this.worst, gapMs);
    const bin = Math.min(this.bins.length - 1, Math.ceil(gapMs));
    this.bins[bin] = (this.bins[bin] ?? 0) + 1;
    if (!jank) return;
    this.janks++;
    this.causes[jank]++;
  }

  summary(): SessionSummary | null {
    if (this.frames === 0) return null;
    return {
      seconds: this.total / 1000,
      frames: this.frames,
      fps: round1((this.frames * 1000) / this.total),
      p95: this.percentile(PERF.percentile),
      p99: this.percentile(PERF.tail),
      worst: round1(this.worst),
      janks: this.janks,
      causes: { ...this.causes },
    };
  }

  private percentile(p: number): number {
    const target = Math.ceil(p * this.frames);
    let seen = 0;
    for (let ms = 0; ms < this.bins.length; ms++) {
      seen += this.bins[ms] ?? 0;
      if (seen >= target) return ms;
    }
    return this.bins.length - 1;
  }

  reset(): void {
    this.bins.fill(0);
    this.frames = 0;
    this.total = 0;
    this.janks = 0;
    this.worst = 0;
    for (const cause of PERF_CAUSES) this.causes[cause] = 0;
  }
}

const cut = (value: string, max: number): string => value.trim().slice(0, max);

export function reportRow(summary: SessionSummary, ctx: ReportContext): PerfReportRow | null {
  if (summary.seconds < PERF_REPORT.minSeconds) return null;
  const { text } = PERF_REPORT;
  return {
    build: cut(ctx.build, text.build) || '-',
    area: cut(ctx.area, text.area) || '-',
    tier: ctx.tier,
    relief: Math.max(0, Math.min(10, Math.round(ctx.relief))),
    fps_cap: Math.max(0, Math.min(240, Math.round(ctx.fpsCap))),
    jank_ms: Math.max(1, Math.min(1000, Math.round(ctx.jankMs))),
    gpu: cut(ctx.gpu, text.gpu),
    touch: ctx.touch,
    screen: cut(`${String(Math.round(ctx.width))}x${String(Math.round(ctx.height))}@${String(round1(ctx.ratio))}`, text.screen),
    seconds: Math.max(1, Math.round(summary.seconds)),
    frames: summary.frames,
    fps: summary.fps,
    p95: summary.p95,
    p99: summary.p99,
    worst: summary.worst,
    janks: summary.janks,
    jank_area: summary.causes.area,
    jank_shader: summary.causes.shader,
    jank_chunk: summary.causes.chunk,
    jank_upload: summary.causes.upload,
    jank_gpu: summary.causes.gpu,
    jank_other: summary.causes.other,
  };
}
