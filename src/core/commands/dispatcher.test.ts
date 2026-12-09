import { applyPatches } from 'immer';
import { describe, expect, it, vi } from 'vitest';
import { TIME } from '../../config/balance';
import { EventBus, type GameEvent } from '../events';
import { createLogger, type LogLevel } from '../logger';
import { createRng } from '../rng';
import { createInitialState } from '../state';
import { CommandDispatcher, HANDLERS, reject, succeed, type Command, type HandlerMap } from './index';

const silent = createLogger('test', { sink: () => undefined });

function setup(handlers: HandlerMap = HANDLERS, seed = 42) {
  const logs: LogLevel[] = [];
  const log = createLogger('test', { sink: (level) => logs.push(level) });
  const bus = new EventBus(silent);
  const events: GameEvent[] = [];
  bus.onAny((e) => events.push(e));
  const initial = createInitialState({ householdId: 'hh', seed, createdAt: '2026-11-23T00:00:00.000Z' });
  const dispatcher = new CommandDispatcher(initial, bus, handlers, log);
  return { dispatcher, events, logs, initial };
}

const setFlag = (key: string, value: boolean | number | string = true): Command => ({
  type: 'world/setFlag',
  by: 'A',
  key,
  value,
});

describe('CommandDispatcher — jalur sukses', () => {
  it('mengubah state, mengirim event ke bus, dan memberi patch', () => {
    const { dispatcher, events } = setup();
    const result = dispatcher.dispatch(setFlag('ch1.met'));
    expect(result.ok).toBe(true);
    expect(dispatcher.getState().world.flags['ch1.met']).toBe(true);
    expect(events).toEqual([{ type: 'world/flagChanged', by: 'A', key: 'ch1.met', value: true, previous: undefined }]);
    expect(result.patches).toEqual([{ op: 'add', path: ['world', 'flags', 'ch1.met'], value: true }]);
  });
  it('immutable: state lama tidak berubah, state baru beku', () => {
    const { dispatcher } = setup();
    const before = dispatcher.getState();
    dispatcher.dispatch(setFlag('a'));
    expect(before.world.flags).toEqual({});
    expect(dispatcher.getState()).not.toBe(before);
    expect(() => {
      (dispatcher.getState().world.flags as Record<string, unknown>).hack = 1;
    }).toThrow();
  });
  it('inversePatches mengembalikan state sebelumnya (dasar rollback prediksi P6-05)', () => {
    const { dispatcher } = setup();
    const before = dispatcher.getState();
    const { inversePatches } = dispatcher.dispatch(setFlag('a', 3));
    expect(applyPatches(dispatcher.getState(), inversePatches)).toEqual(before);
  });
  it('nilai sama → sukses tanpa event dan tanpa patch', () => {
    const { dispatcher, events } = setup();
    dispatcher.dispatch(setFlag('a'));
    events.length = 0;
    const again = dispatcher.dispatch(setFlag('a'));
    expect(again).toMatchObject({ ok: true, events: [], patches: [] });
    expect(events).toEqual([]);
  });
  it('subscriber diberi tahu dengan command & patch', () => {
    const { dispatcher } = setup();
    const listener = vi.fn();
    dispatcher.subscribe(listener);
    const cmd = setFlag('b');
    dispatcher.dispatch(cmd);
    expect(listener).toHaveBeenCalledWith(dispatcher.getState(), {
      command: cmd,
      patches: [{ op: 'add', path: ['world', 'flags', 'b'], value: true }],
    });
  });
});

describe('CommandDispatcher — atomik saat gagal', () => {
  it.each([
    ['key kosong', ''],
    ['key diawali angka', '1abc'],
    ['key terlalu panjang', `a${'x'.repeat(64)}`],
  ])('menolak %s tanpa mengubah state', (_, key) => {
    const { dispatcher, events, initial } = setup();
    const result = dispatcher.dispatch(setFlag(key));
    expect(result).toEqual({
      ok: false,
      reason: 'error.invalidCommand',
      events: [],
      patches: [],
      inversePatches: [],
    });
    expect(dispatcher.getState()).toEqual(initial);
    expect(events).toEqual([]);
  });
  it('menolak nilai bukan angka hingga (data jaringan rusak)', () => {
    const { dispatcher } = setup();
    expect(dispatcher.dispatch(setFlag('a', Number.NaN)).ok).toBe(false);
  });
  it('handler yang sempat memutasi lalu reject → mutasinya dibatalkan', () => {
    const handlers: HandlerMap = {
      'world/setFlag': (draft) => {
        draft.world.flags.partial = true;
        draft.players.A.wallet = 999;
        return reject('error.invalidCommand');
      },
      'world/syncClock': HANDLERS['world/syncClock'],
      'world/dayTick': HANDLERS['world/dayTick'],
    };
    const { dispatcher, initial } = setup(handlers);
    const before = dispatcher.getState();
    dispatcher.dispatch(setFlag('a'));
    expect(dispatcher.getState()).toBe(before);
    expect(dispatcher.getState()).toEqual(initial);
  });
  it('handler crash → error.internal, state utuh, error dicatat', () => {
    const handlers: HandlerMap = {
      'world/setFlag': (draft) => {
        draft.players.A.wallet = 1;
        throw new Error('bug');
      },
      'world/syncClock': HANDLERS['world/syncClock'],
      'world/dayTick': HANDLERS['world/dayTick'],
    };
    const { dispatcher, initial, logs } = setup(handlers);
    expect(dispatcher.dispatch(setFlag('a'))).toMatchObject({ ok: false, reason: 'error.internal' });
    expect(dispatcher.getState()).toEqual(initial);
    expect(logs).toContain('error');
  });
  it('Command tidak dikenal (mis. dari klien versi lain) → error.unknownCommand', () => {
    const { dispatcher } = setup();
    const unknown = { type: 'farm/teleport', by: 'B' } as unknown as Command;
    expect(dispatcher.dispatch(unknown)).toMatchObject({ ok: false, reason: 'error.unknownCommand' });
  });
});

describe('CommandDispatcher — RNG deterministik lewat Command', () => {
  const rollHandlers = (fail: boolean): HandlerMap => ({
    'world/setFlag': (draft, cmd) => {
      const roll = createRng(draft.world).int(1, 100);
      if (fail) return reject('error.invalidCommand');
      draft.world.flags[cmd.key] = roll;
      return succeed();
    },
    'world/syncClock': HANDLERS['world/syncClock'],
    'world/dayTick': HANDLERS['world/dayTick'],
  });
  it('host & klien dengan seed sama mendapat hasil acak yang sama', () => {
    const run = () => {
      const { dispatcher } = setup(rollHandlers(false), 7);
      for (const key of ['r1', 'r2', 'r3']) dispatcher.dispatch(setFlag(key));
      return dispatcher.getState().world.flags;
    };
    expect(run()).toEqual(run());
  });
  it('Command gagal tidak memajukan RNG', () => {
    const { dispatcher, initial } = setup(rollHandlers(true));
    dispatcher.dispatch(setFlag('x'));
    expect(dispatcher.getState().world.rngState).toBe(initial.world.rngState);
  });
  it('Command sukses memajukan RNG', () => {
    const { dispatcher, initial } = setup(rollHandlers(false));
    dispatcher.dispatch(setFlag('x'));
    expect(dispatcher.getState().world.rngState).not.toBe(initial.world.rngState);
  });
});

describe('Command world/syncClock (P2-01)', () => {
  const at = (minutes: number) => TIME.epochMs + minutes * TIME.msPerGameMinute;
  it('menulis jam bersama ke state & memancarkan world/dayStarted hanya saat hari berganti (06:00)', () => {
    const { dispatcher, events } = setup();
    const day = TIME.minutesPerDay;
    expect(dispatcher.dispatch({ type: 'world/syncClock', nowMs: at(day * 30 + 7 * 60) }).ok).toBe(true);
    expect(dispatcher.getState().world.clock).toEqual({ day: 3, season: 'summer', year: 1, minute: 7 * 60 });
    expect(events.map((e) => e.type)).toEqual(['world/dayStarted']);
    dispatcher.dispatch({ type: 'world/syncClock', nowMs: at(day * 30 + 9 * 60) });
    expect(dispatcher.getState().world.clock.minute).toBe(9 * 60);
    expect(events).toHaveLength(1);
    dispatcher.dispatch({ type: 'world/syncClock', nowMs: at(day * 31 + 6 * 60) });
    expect(events.at(-1)).toEqual({ type: 'world/dayStarted', day: 4, season: 'summer', year: 1 });
  });
  it('sinkron awal (quiet) menulis jam tanpa memicu pergantian hari', () => {
    const { dispatcher, events } = setup();
    dispatcher.dispatch({ type: 'world/syncClock', nowMs: at(TIME.minutesPerDay * 5 + 8 * 60), quiet: true });
    expect(dispatcher.getState().world.clock.day).toBe(6);
    expect(events).toEqual([]);
  });
  it('waktu tidak sah ditolak, state utuh', () => {
    const { dispatcher, initial } = setup();
    expect(dispatcher.dispatch({ type: 'world/syncClock', nowMs: Number.NaN })).toMatchObject({
      ok: false,
      reason: 'error.invalidCommand',
    });
    expect(dispatcher.getState()).toEqual(initial);
  });
});

describe('Command world/dayTick (P2-04a)', () => {
  const dayAt = (dayIndex: number, hour = 10) => TIME.epochMs + (dayIndex * TIME.minutesPerDay + hour * 60) * TIME.msPerGameMinute;
  it('dunia baru: mencatat hari ini tanpa menjalankan hari lama', () => {
    const { dispatcher, events } = setup();
    expect(dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(40) }).ok).toBe(true);
    expect(dispatcher.getState().world.lastTickDay).toBe(40);
    expect(events).toEqual([]);
  });
  it('pergantian hari menjalankan Day Tick sekali, memancarkan world/dayTicked', () => {
    const { dispatcher, events } = setup();
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(40) });
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(40, 23) });
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(41, 5) });
    expect(events).toEqual([]);
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(41, 6) });
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(41, 7) });
    expect(events).toEqual([{ type: 'world/dayTicked', days: [41], skipped: 0 }]);
    expect(dispatcher.getState().world.lastTickDay).toBe(41);
  });
  it('kembali setelah lama: maks. 7 hari dijalankan, sisanya diringkas; waktu mundur diabaikan', () => {
    const { dispatcher, events } = setup();
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(40) });
    dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(60) });
    expect(events).toEqual([{ type: 'world/dayTicked', days: [54, 55, 56, 57, 58, 59, 60], skipped: 13 }]);
    const before = dispatcher.getState();
    expect(dispatcher.dispatch({ type: 'world/dayTick', nowMs: dayAt(45) }).patches).toEqual([]);
    expect(dispatcher.getState()).toBe(before);
  });
  it('waktu tidak sah ditolak', () => {
    const { dispatcher } = setup();
    expect(dispatcher.dispatch({ type: 'world/dayTick', nowMs: Number.POSITIVE_INFINITY })).toMatchObject({
      ok: false,
      reason: 'error.invalidCommand',
    });
    expect(dispatcher.getState().world.lastTickDay).toBeNull();
  });
});
