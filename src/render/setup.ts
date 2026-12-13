import { BENCH, GRAPHICS, type Tier } from '../config/graphics';
import { setDynamicScale, refreshView } from '../config/game';
import type { Engine } from '../engine/engine';
import { worldCurve } from './curve';
import { profile, setRelief, setTier } from './look';
import { ReliefGovernor, reliefLadder, type Relieved } from './relief';
import { parseHour } from './lighting/logic';
import { benchTier, measureBench, parseBench, type BenchResult } from './bench';
import { fpsTarget, type DeviceInfo } from './quality';
import { effectiveCurve, parseStored, resolveGraphics, serialize, tierOf, type GraphicsSettings } from './settings';

function readStored(key: string = GRAPHICS.storageKey): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(value: string, key: string = GRAPHICS.storageKey): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

export interface ProfileTarget {
  applyProfile(): void;
}

export class GraphicsRuntime {
  readonly hour: number | null;
  private current: GraphicsSettings;
  private tierValue: Tier;
  private engine: Engine | null = null;
  private readonly targets: ProfileTarget[] = [];
  private readonly device: DeviceInfo;
  private readonly steady: boolean;
  private ladder: Relieved[];
  private governor: ReliefGovernor;
  private benchResult: BenchResult | null = null;
  private benchRuns = 0;

  constructor() {
    const params = new URLSearchParams(location.search);
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.steady = import.meta.env.MODE === 'test';
    this.device = {
      coarse: window.matchMedia('(pointer: coarse)').matches,
      memoryGb: this.steady ? undefined : nav.deviceMemory,
      cores: this.steady ? undefined : nav.hardwareConcurrency || undefined,
    };
    const resolved = resolveGraphics(
      { gfx: params.get('gfx'), fx: params.get('fx'), curve: params.get('curve'), camera: params.get('camera') },
      parseStored(readStored()),
      this.device,
      this.steady,
    );
    this.current = resolved.settings;
    this.tierValue = resolved.tier;
    this.hour = parseHour(params.get('hour'));
    setTier(this.tierValue);
    this.ladder = reliefLadder(GRAPHICS.tiers[this.tierValue]);
    this.governor = new ReliefGovernor(this.ladder.length - 1);
    document.documentElement.dataset.gfx = this.tierValue;
    worldCurve.setMode(GRAPHICS.curve.bend[effectiveCurve(this.current)]);
    worldCurve.setFlat(false, true);
  }

  get settings(): GraphicsSettings {
    return this.current;
  }

  get tier(): Tier {
    return this.tierValue;
  }

  get fps(): number {
    return fpsTarget(this.current.fps, this.device);
  }

  get bench(): { result: BenchResult | null; runs: number } {
    return { result: this.benchResult, runs: this.benchRuns };
  }

  async calibrate(gpu: string): Promise<void> {
    const forced = new URLSearchParams(location.search).get(BENCH.param) === '1';
    if (this.steady && !forced) return;
    let result = parseBench(readStored(BENCH.storageKey), gpu);
    if (!result) {
      await new Promise((resolve) => setTimeout(resolve, BENCH.paintMs));
      result = measureBench(gpu);
      if (!result) return;
      this.benchRuns++;
      writeStored(JSON.stringify(result), BENCH.storageKey);
    }
    this.benchResult = result;
    this.device.bench = benchTier(result);
    this.retier();
    this.engine?.setFpsTarget(this.fps);
  }

  attach(engine: Engine, targets: ProfileTarget[]): void {
    this.engine = engine;
    this.targets.push(...targets);
    engine.fx = this.current.fx;
    engine.setFpsTarget(this.fps);
    engine.onFrame = (dt) => {
      if (this.current.tier !== 'auto' || this.steady || !this.governor.push(dt, this.fps)) return;
      this.applyRelief();
    };
  }

  update(next: GraphicsSettings): void {
    const before = this.current;
    this.current = next;
    writeStored(serialize(next));
    if (effectiveCurve(next) !== effectiveCurve(before)) worldCurve.setMode(GRAPHICS.curve.bend[effectiveCurve(next)]);
    this.retier();
    if (this.engine) {
      this.engine.fx = next.fx;
      this.engine.setFpsTarget(this.fps);
    }
  }

  private retier(): void {
    const tier = tierOf(this.current.tier, this.device);
    if (tier === this.tierValue) return;
    this.tierValue = tier;
    setTier(tier);
    document.documentElement.dataset.gfx = tier;
    this.ladder = reliefLadder(GRAPHICS.tiers[tier]);
    this.governor = new ReliefGovernor(this.ladder.length - 1);
    setDynamicScale(1);
    for (const target of this.targets) target.applyProfile();
    this.engine?.rebuildFx();
    refreshView();
  }

  get relief(): { level: number; levels: number } {
    return { level: this.governor.level, levels: this.ladder.length };
  }

  forceRelief(level: number): void {
    this.governor.level = Math.max(0, Math.min(this.ladder.length - 1, Math.round(level)));
    this.applyRelief();
  }

  private applyRelief(): void {
    const step = this.ladder[this.governor.level] ?? this.ladder[0];
    if (!step) return;
    const ssao = profile().fx.ssao;
    setRelief(this.governor.level === 0 ? null : step.profile);
    setDynamicScale(step.scale);
    for (const target of this.targets) target.applyProfile();
    if (profile().fx.ssao !== ssao) this.engine?.rebuildFx();
    refreshView();
  }
}
