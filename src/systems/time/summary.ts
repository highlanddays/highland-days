import type { I18nKey, I18nParams } from '../../content/i18n';
import type { Season } from '../../core/state';
import { dayStartTime } from './dayTick';
import type { Weekday } from './logic';

export interface SummaryLine {
  key: I18nKey;
  params?: I18nParams;
}

export interface DaySummary {
  dayIndex: number;
  weekday: Weekday;
  day: number;
  season: Season;
  year: number;
  passed: number;
  lines: SummaryLine[];
}

export function summarizeDays(ticked: { days: readonly number[]; skipped: number }): DaySummary | null {
  const today = ticked.days.at(-1);
  const first = ticked.days[0];
  if (today === undefined || first === undefined) return null;
  const now = dayStartTime(today);
  const before = dayStartTime(first - ticked.skipped - 1);
  const passed = ticked.days.length + ticked.skipped;
  const lines: SummaryLine[] = [];
  if (passed > 1) lines.push({ key: 'summary.away', params: { count: passed } });
  if (now.year !== before.year) lines.push({ key: 'summary.year', params: { year: now.year } });
  else if (now.season !== before.season) lines.push({ key: 'summary.season', params: { season: now.season } });
  if (lines.length === 0) lines.push({ key: 'summary.quiet' });
  return { dayIndex: today, weekday: now.weekday, day: now.day, season: now.season, year: now.year, passed, lines };
}
