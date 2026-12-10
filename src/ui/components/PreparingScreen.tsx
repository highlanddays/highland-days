import { t } from '../../content/i18n';

export function PreparingScreen() {
  return (
    <div class="download preparing" role="status" aria-live="polite">
      <p class="download-title">{t('download.preparing')}</p>
      <div class="download-track preparing-track" aria-hidden="true">
        <div class="preparing-fill" />
      </div>
    </div>
  );
}
