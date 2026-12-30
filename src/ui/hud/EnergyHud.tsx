import { t } from '../../content/i18n';
import { uiStore } from '../uiState';
import { useStore } from '../useStore';

export function EnergyHud() {
  const energy = useStore(uiStore, (s) => s.energy);
  if (!energy) return null;
  const status = energy.sleeping ? t('hud.sleeping') : energy.soaking ? t('hud.soaking') : energy.sleepy ? t('hud.sleepy') : null;
  const label = t('hud.energyLabel', { value: energy.value });
  return (
    <div
      class={`energy-hud${energy.value <= 25 ? ' low' : ''}${energy.sleeping ? ' sleeping' : ''}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={energy.value}
      aria-label={status ? `${label}, ${status}` : label}
      data-testid="energy-hud"
    >
      <span class="energy-icon" aria-hidden="true">
        ⚡
      </span>
      <span class="energy-track">
        <span class="energy-fill" style={{ width: `${String(energy.value)}%` }} />
      </span>
      {status && (
        <span class="energy-status" data-testid="energy-status">
          {status}
        </span>
      )}
    </div>
  );
}
