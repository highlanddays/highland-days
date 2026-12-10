import { t } from '../../content/i18n';
import type { SummaryLine } from '../../systems/time/summary';
import { uiStore } from '../uiState';
import { useStore } from '../useStore';
import { SEASON_KEY, WEEKDAY_KEY } from './calendar';

const SEASONS = new Set(Object.keys(SEASON_KEY));

function lineText(line: SummaryLine): string {
  const season = line.params?.season;
  if (typeof season === 'string' && SEASONS.has(season))
    return t(line.key, { ...line.params, season: t(SEASON_KEY[season as keyof typeof SEASON_KEY]) });
  return t(line.key, line.params);
}

export function DaySummaryCard() {
  const summary = useStore(uiStore, (s) => s.daySummary);
  if (!summary) return null;
  const date = t('hud.date', { weekday: t(WEEKDAY_KEY[summary.weekday]), day: summary.day, season: t(SEASON_KEY[summary.season]) });
  return (
    <section class={`day-summary season-${summary.season}`} role="status" aria-live="polite" data-testid="day-summary">
      <header class="day-summary-head">
        <span class="day-summary-title">{t('summary.title')}</span>
        <button
          type="button"
          class="day-summary-close interactive"
          aria-label={t('summary.close')}
          onClick={() => {
            uiStore.set({ daySummary: null });
          }}
        >
          ×
        </button>
      </header>
      <p class="day-summary-date">
        {date} · {t('hud.year', { year: summary.year })}
      </p>
      <ul class="day-summary-lines">
        {summary.lines.map((line) => (
          <li key={line.key}>{lineText(line)}</li>
        ))}
      </ul>
    </section>
  );
}
