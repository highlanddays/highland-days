import { t, type I18nKey } from '../../content/i18n';
import type { Season } from '../../core/state';
import { formatClock, uiMinutes, weekdayOf, type Weekday } from '../../systems/time/logic';
import { uiStore } from '../uiState';
import { useStore } from '../useStore';

const WEEKDAY_KEY: Record<Weekday, I18nKey> = {
  monday: 'weekday.monday',
  tuesday: 'weekday.tuesday',
  wednesday: 'weekday.wednesday',
  thursday: 'weekday.thursday',
  friday: 'weekday.friday',
  saturday: 'weekday.saturday',
  sunday: 'weekday.sunday',
};

const SEASON_KEY: Record<Season, I18nKey> = {
  spring: 'season.spring',
  summer: 'season.summer',
  autumn: 'season.autumn',
  winter: 'season.winter',
};

export function ClockHud() {
  const clock = useStore(uiStore, (s) => s.clock);
  if (!clock) return null;
  const shown = uiMinutes(clock.minute);
  const time = formatClock({ hour: Math.floor(shown / 60), minute: shown % 60 });
  const date = t('hud.date', { weekday: t(WEEKDAY_KEY[weekdayOf(clock)]), day: clock.day, season: t(SEASON_KEY[clock.season]) });
  const year = t('hud.year', { year: clock.year });
  return (
    <div
      class={`clock-hud season-${clock.season}`}
      role="status"
      aria-label={t('hud.clockLabel', { time, date, year })}
      data-testid="clock-hud"
    >
      <span class="clock-time">{time}</span>
      <span class="clock-date">{date}</span>
      <span class="clock-year">{year}</span>
    </div>
  );
}
