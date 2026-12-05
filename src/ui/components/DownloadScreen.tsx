import { t } from '../../content/i18n';
import { formatMb, progressOf } from '../../systems/download';
import { loadingBarFill } from '../../utils/progress';
import { uiStore, type DownloadView } from '../uiState';

const INNER = 236;

export function DownloadScreen({ view }: { view: DownloadView }) {
  const { fillWidth, percent } = loadingBarFill(progressOf(view), INNER);
  const retry = () => {
    uiStore.set({ download: { ...view, failed: false } });
  };
  return (
    <div class="download" role="status" aria-live="polite">
      <p class="download-title">{t('download.title')}</p>
      <div class="download-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div class="download-fill" style={{ width: `calc(var(--px) * ${String(fillWidth)})` }} />
      </div>
      <p class="download-label">
        {t('download.progress', { percent, loaded: formatMb(Math.min(view.loaded, view.total)), total: formatMb(view.total) })}
      </p>
      {view.failed ? (
        <>
          <p class="download-note" role="alert">
            {t('download.failed')}
          </p>
          <button type="button" class="download-retry interactive" onClick={retry}>
            {t('download.retry')}
          </button>
        </>
      ) : (
        <p class="download-note">{t('download.note')}</p>
      )}
    </div>
  );
}
