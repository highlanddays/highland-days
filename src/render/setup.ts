import { BENCH, GRAPHICS, type Tier } from '../config/graphics';
import { setDynamicScale, refreshView } from '../config/game';
import type { Engine } from '../engine/engine';
import { worldCurve } from './curve';
import { setTier } from './look';
import { parseHour } from './lighting/logic';
import { benchTier, measureBench, parseBench, type BenchResult } from './bench';
import { DynamicResolution, fpsTarget, type DeviceInfo } from './quality';
import { parseStored, resolveGraphics, serialize, tierOf, type GraphicsSettings } from './settings';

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
  private dynamic = new DynamicResolution();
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
      { gfx: params.get('gfx'), fx: params.get('fx'), curve: params.get('curve') },
      parseStored(readStored()),
      this.device,
      this.steady,
    );
    this.current = resolved.settings;
    this.tierValue = resolved.tier;
    this.hour = parseHour(params.get('hour'));
    setTier(this.tierValue);
    document.documentElement.dataset.gfx = this.tierValue;
    worldCurve.setMode(GRAPHICS.curve.bend[this.current.curve]);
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
      if (this.current.tier !== 'auto' || this.steady || !this.dynamic.push(dt)) return;
      setDynamicScale(this.dynamic.scale);
      refreshView();
    };
  }

  update(next: GraphicsSettings): void {
    const before = this.current;
    this.current = next;
    writeStored(serialize(next));
    if (next.curve !== before.curve) worldCurve.setMode(GRAPHICS.curve.bend[next.curve]);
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
    this.dynamic = new DynamicResolution();
    setDynamicScale(1);
    for (const target of this.targets) target.applyProfile();
    this.engine?.rebuildFx();
    refreshView();
  }
}
