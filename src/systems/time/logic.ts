import { TIME } from '../../config/balance';
import type { Season } from '../../core/state';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type TimeRules = typeof TIME;

export interface GameTime {
  totalMinutes: number;
  dayIndex: number;
  hour: number;
  minute: number;
  minuteOfDay: number;
  weekday: Weekday;
  season: Season;
  day: number;
  year: number;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

export const gameMinutesAt = (nowMs: number, rules: TimeRules = TIME): number =>
  Math.floor((nowMs - rules.epochMs) / rules.msPerGameMinute);

export function timeFromMinutes(totalMinutes: number, rules: TimeRules = TIME): GameTime {
  const minuteOfDay = mod(totalMinutes, rules.minutesPerDay);
  const dayIndex = Math.floor((totalMinutes - rules.dayStartMinute) / rules.minutesPerDay);
  const seasonIndex = Math.floor(dayIndex / rules.daysPerSeason);
  return {
    totalMinutes,
    dayIndex,
    hour: Math.floor(minuteOfDay / 60),
    minute: minuteOfDay % 60,
    minuteOfDay,
    weekday: WEEKDAYS[mod(dayIndex, rules.daysPerWeek)] ?? 'monday',
    season: SEASONS[mod(seasonIndex, rules.seasonsPerYear)] ?? 'spring',
    day: mod(dayIndex, rules.daysPerSeason) + 1,
    year: Math.floor(seasonIndex / rules.seasonsPerYear) + 1,
  };
}

export const gameTimeAt = (nowMs: number, rules: TimeRules = TIME): GameTime => timeFromMinutes(gameMinutesAt(nowMs, rules), rules);

export const toClock = (t: GameTime): { day: number; season: Season; year: number; minute: number } => ({
  day: t.day,
  season: t.season,
  year: t.year,
  minute: t.minuteOfDay,
});

export const hourOf = (nowMs: number, rules: TimeRules = TIME): number =>
  mod((nowMs - rules.epochMs) / rules.msPerGameMinute, rules.minutesPerDay) / 60;

export const uiMinutes = (totalMinutes: number, rules: TimeRules = TIME): number =>
  Math.floor(totalMinutes / rules.uiTickMinutes) * rules.uiTickMinutes;

export function msUntilUiTick(nowMs: number, rules: TimeRules = TIME): number {
  const span = rules.uiTickMinutes * rules.msPerGameMinute;
  return span - mod(nowMs - rules.epochMs, span);
}

export function nextDayStartMs(nowMs: number, rules: TimeRules = TIME): number {
  const t = gameTimeAt(nowMs, rules);
  const startMinute = (t.dayIndex + 1) * rules.minutesPerDay + rules.dayStartMinute;
  return rules.epochMs + startMinute * rules.msPerGameMinute;
}

export const formatClock = (t: Pick<GameTime, 'hour' | 'minute'>): string =>
  `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;

export interface ClockSample {
  sentMs: number;
  serverMs: number;
  receivedMs: number;
}

export function clockOffset(samples: readonly ClockSample[]): number {
  const offsets = samples
    .filter((s) => s.receivedMs >= s.sentMs)
    .map((s) => s.serverMs - (s.sentMs + s.receivedMs) / 2)
    .sort((a, b) => a - b);
  if (offsets.length === 0) return 0;
  const mid = Math.floor(offsets.length / 2);
  return offsets.length % 2 === 1 ? (offsets[mid] ?? 0) : ((offsets[mid - 1] ?? 0) + (offsets[mid] ?? 0)) / 2;
}

export class SharedClock {
  private offsetMs = 0;
  private readonly deviceNow: () => number;
  private readonly rules: TimeRules;

  constructor(deviceNow: () => number = Date.now, rules: TimeRules = TIME) {
    this.deviceNow = deviceNow;
    this.rules = rules;
  }

  sync(samples: readonly ClockSample[]): number {
    this.offsetMs = clockOffset(samples.slice(-this.rules.clockSamples));
    return this.offsetMs;
  }

  get offset(): number {
    return this.offsetMs;
  }

  nowMs(): number {
    return this.deviceNow() + this.offsetMs;
  }

  time(): GameTime {
    return gameTimeAt(this.nowMs(), this.rules);
  }
}

export function dayIndexOf(clock: { day: number; season: Season; year: number }, rules: TimeRules = TIME): number {
  const seasonIndex = Math.max(0, SEASONS.indexOf(clock.season));
  return ((clock.year - 1) * rules.seasonsPerYear + seasonIndex) * rules.daysPerSeason + clock.day - 1;
}

export const weekdayOf = (clock: { day: number; season: Season; year: number }, rules: TimeRules = TIME): Weekday =>
  WEEKDAYS[mod(dayIndexOf(clock, rules), rules.daysPerWeek)] ?? 'monday';
