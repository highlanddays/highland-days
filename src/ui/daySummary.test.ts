import { describe, expect, it } from 'vitest';
import { DAY_SUMMARY } from '../config/ui';
import { EventBus } from '../core/events';
import { createLogger } from '../core/logger';
import { connectDaySummary } from './daySummary';
import { createStore } from './store';
import type { UiState } from './uiState';
import { uiStore } from './uiState';

function setup() {
  const timers: { at: number; run: () => void }[] = [];
  let now = 0;
  const clock = { now: () => now, setTimeout: (run: () => void, ms: number) => timers.push({ at: now + ms, run }) };
  const advance = (ms: number) => {
    now += ms;
    for (const timer of timers.filter((x) => x.at <= now)) timer.run();
  };
  const bus = new EventBus(createLogger('test', { sink: () => undefined }));
  const store = createStore<UiState>({ ...uiStore.get(), daySummary: null });
  connectDaySummary(bus, store, clock);
  return { bus, store, advance };
}

describe('ringkasan hari di UI (P2-04c)', () => {
  it('world/dayTicked memunculkan ringkasan lalu hilang sendiri', () => {
    const { bus, store, advance } = setup();
    bus.emit({ type: 'world/dayTicked', days: [1], skipped: 0 });
    expect(store.get().daySummary).toMatchObject({ day: 2, lines: [{ key: 'summary.quiet' }] });
    advance(DAY_SUMMARY.durationMs);
    expect(store.get().daySummary).toBeNull();
  });
  it('ringkasan baru tidak dihapus oleh timer ringkasan lama; tanpa hari → diabaikan', () => {
    const { bus, store, advance } = setup();
    bus.emit({ type: 'world/dayTicked', days: [1], skipped: 0 });
    advance(DAY_SUMMARY.durationMs / 2);
    bus.emit({ type: 'world/dayTicked', days: [2], skipped: 0 });
    advance(DAY_SUMMARY.durationMs / 2);
    expect(store.get().daySummary?.day).toBe(3);
    bus.emit({ type: 'world/dayTicked', days: [], skipped: 0 });
    expect(store.get().daySummary?.day).toBe(3);
  });
});
