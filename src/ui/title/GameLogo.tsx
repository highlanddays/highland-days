import { LOGO } from '../../config/ui';
import { t } from '../../content/i18n';

export function GameLogo() {
  return (
    <div class="logo">
      <img class="logo-img" src={LOGO.src} width={LOGO.width} height={LOGO.height} alt={t('game.title')} draggable={false} />
    </div>
  );
}
