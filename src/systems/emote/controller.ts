import { HOTBAR_ACTIONS } from '../../input/actions';
import type { InputState } from '../../input/logic';
import { uiStore } from '../../ui/uiState';
import { startEmote, stepEmote, type EmotePlay } from './logic';
import { drainEmoteRequests, type EmoteRequest } from './requests';
import type { EmoteDef } from './schema';

export class EmoteController {
  private play: EmotePlay | null = null;
  private open = false;
  private readonly defs: readonly EmoteDef[];

  constructor(defs: readonly EmoteDef[]) {
    this.defs = defs;
  }

  get playing(): EmotePlay | null {
    return this.play;
  }

  get wheelOpen(): boolean {
    return this.open;
  }

  update(dt: number, input: InputState, ready: boolean, tapped: boolean): EmotePlay | null {
    const requests = drainEmoteRequests();
    if (input.justPressed('emote') || tapped) requests.push({ type: 'toggle' });
    if (this.open)
      this.defs.forEach((def, i) => {
        const key = HOTBAR_ACTIONS[i];
        if (key && input.justPressed(key)) requests.push({ type: 'play', id: def.id });
      });
    let started: EmotePlay | null = null;
    this.play = stepEmote(this.play, dt, ready);
    for (const r of requests) started = this.apply(r, ready) ?? started;
    if (!ready) this.open = false;
    this.sync();
    return started;
  }

  private apply(r: EmoteRequest, ready: boolean): EmotePlay | null {
    if (r.type === 'close') this.open = false;
    else if (r.type === 'toggle') this.open = ready && !this.open;
    else if (ready) {
      this.open = false;
      this.play = startEmote(this.defs, r.id);
      return this.play;
    }
    return null;
  }

  private sync(): void {
    const next = this.open ? this.defs.map((d) => ({ id: d.id, label: d.label })) : null;
    if ((uiStore.get().emoteWheel === null) !== (next === null)) uiStore.set({ emoteWheel: next });
  }
}
