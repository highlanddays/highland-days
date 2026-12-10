import { DAY_SUMMARY } from '../config/ui';
import type { EventBus } from '../core/events';
import { summarizeDays } from '../systems/time/summary';
import { uiClock, type Clock } from './clock';
import type { Store } from './store';
import type { UiState } from './uiState';

export function connectDaySummary(bus: EventBus, store: Store<UiState>, clock: Clock = uiClock): () => void {
  return bus.on('world/dayTicked', (event) => {
    const summary = summarizeDays(event);
    if (!summary) return;
    store.set({ daySummary: summary });
    clock.setTimeout(() => {
      if (store.get().daySummary === summary) store.set({ daySummary: null });
    }, DAY_SUMMARY.durationMs);
  });
}
