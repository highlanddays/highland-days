import { t } from '../../content/i18n';
import { PERF_CAUSES } from '../../debug/perf';
import { uiStore } from '../uiState';
import { useStore } from '../useStore';

export function PerfPanel() {
  const perf = useStore(uiStore, (s) => s.perf);
  if (!perf) return null;
  return (
    <div class="perf-panel" data-testid="perf-panel">
      <div class="perf-fps">
        {perf.fps} FPS · {perf.ms} ms
      </div>
      <div>
        p95 {perf.p95} ms · p99 {perf.p99} ms · {t('perf.work')} {perf.work} ms
      </div>
      <div>
        {t('perf.janks')} (&gt; {perf.jankMs} ms) {perf.janks} · {t('perf.worst')} {perf.worst} ms
      </div>
      <div class="perf-causes">{PERF_CAUSES.map((c) => `${t(`perf.cause.${c}`)} ${String(perf.causes[c])}`).join(' · ')}</div>
    </div>
  );
}
