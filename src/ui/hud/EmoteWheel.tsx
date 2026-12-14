import { DEFAULT_BINDINGS } from '../../config/controls';
import { HOTBAR_ACTIONS } from '../../input/actions';
import { t, type I18nKey } from '../../content/i18n';
import { requestEmote } from '../../systems/emote/requests';
import { keyLabel } from '../../world/interact/logic';
import { uiStore } from '../uiState';
import { useStore } from '../useStore';

const stop = (e: Event) => {
  e.stopPropagation();
};

export function EmoteWheel() {
  const choices = useStore(uiStore, (s) => s.emoteWheel);
  const touch = useStore(uiStore, (s) => s.touch);
  if (!choices) return null;
  return (
    <div class="emote-wheel interactive" role="menu" aria-label={t('emote.title')} onPointerDown={stop}>
      {choices.map((c, i) => (
        <button
          key={c.id}
          type="button"
          role="menuitem"
          class={`emote-choice emote-${c.id}`}
          onClick={() => {
            requestEmote({ type: 'play', id: c.id });
          }}
        >
          <span class="emote-label">{t(c.label as I18nKey)}</span>
          {!touch && <span class="key-cap">{keyLabel(DEFAULT_BINDINGS[HOTBAR_ACTIONS[i] ?? 'hotbar1'][0])}</span>}
        </button>
      ))}
    </div>
  );
}
