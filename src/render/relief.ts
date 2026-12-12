import { GRAPHICS, type ReliefRules, type TierProfile } from '../config/graphics';

export interface Relieved {
  profile: TierProfile;
  scale: number;
}

const sameRelief = (a: Relieved, b: Relieved): boolean =>
  a.scale === b.scale &&
  a.profile.fx.ssao === b.profile.fx.ssao &&
  a.profile.shadowMap === b.profile.shadowMap &&
  a.profile.grassFar === b.profile.grassFar;

export function reliefLadder(base: TierProfile, rules: ReliefRules = GRAPHICS.relief): Relieved[] {
  let current: Relieved = { profile: base, scale: 1 };
  const ladder: Relieved[] = [current];
  for (const step of rules.steps) {
    const next: Relieved = {
      scale: step.scale ?? current.scale,
      profile: {
        ...current.profile,
        fx: { ...current.profile.fx, ssao: step.ssao ?? current.profile.fx.ssao },
        shadowMap: step.shadow === undefined ? current.profile.shadowMap : Math.round(base.shadowMap * step.shadow),
        grassFar: step.far ?? current.profile.grassFar,
      },
    };
    if (!sameRelief(next, current)) ladder.push(next);
    current = next;
  }
  return ladder;
}

export class ReliefGovernor {
  level = 0;
  private readonly max: number;
  private readonly rules: ReliefRules;
  private frames = 0;
  private elapsed = 0;
  private clock = 0;
  private good = 0;
  private hold: number;
  private lastUp = -Infinity;
  private skip = false;

  constructor(max: number, rules: ReliefRules = GRAPHICS.relief) {
    this.max = max;
    this.rules = rules;
    this.hold = rules.stable;
  }

  push(dt: number, target: number): boolean {
    if (!(dt > 0)) return false;
    this.clock += dt;
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < this.rules.window) return false;
    const fps = this.frames / this.elapsed;
    const span = this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    if (this.skip) {
      this.skip = false;
      return false;
    }
    const reference = target > 0 ? target : this.rules.reference;
    if (fps < reference * this.rules.low) {
      this.good = 0;
      if (this.level >= this.max) return false;
      if (this.clock - this.lastUp < this.rules.bounce) this.hold = Math.min(this.rules.maxStable, this.hold * this.rules.backoff);
      return this.move(1);
    }
    if (fps < reference * this.rules.high || this.level === 0) {
      this.good = 0;
      return false;
    }
    this.good += span;
    if (this.good < this.hold) return false;
    this.lastUp = this.clock;
    return this.move(-1);
  }

  private move(step: number): boolean {
    this.level += step;
    this.good = 0;
    this.skip = true;
    return true;
  }
}
