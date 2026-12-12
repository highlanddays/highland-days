import { t } from '../../content/i18n';
import { formatClock, uiMinutes, weekdayOf } from '../../systems/time/logic';
import { SEASON_KEY, WEATHER_KEY, WEEKDAY_KEY } from './calendar';
import { WeatherIcon } from './WeatherIcon';
import { weatherGlyph } from './weather';
import { uiStore } from '../uiState';
import { useStore } from '../useStore';

export function ClockHud() {
  const clock = useStore(uiStore, (s) => s.clock);
  const weather = useStore(uiStore, (s) => s.weather);
  if (!clock) return null;
  const shown = uiMinutes(clock.minute);
  const time = formatClock({ hour: Math.floor(shown / 60), minute: shown % 60 });
  const date = t('hud.date', { weekday: t(WEEKDAY_KEY[weekdayOf(clock)]), day: clock.day, season: t(SEASON_KEY[clock.season]) });
  const year = t('hud.year', { year: clock.year });
  return (
    <div
      class={`clock-hud season-${clock.season}`}
      role="status"
      aria-label={t('hud.clockLabel', {
        time,
        date,
        year,
        weather: weather ? t('hud.weatherLabel', { weather: t(WEATHER_KEY[weather]) }) : '',
      })}
      data-testid="clock-hud"
    >
      {weather && <WeatherIcon glyph={weatherGlyph(weather, shown)} />}
      <span class="clock-time">{time}</span>
      <span class="clock-date">{date}</span>
      <span class="clock-year">{year}</span>
    </div>
  );
}
