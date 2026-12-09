import { planDayTicks, runDayTicks } from '../../systems/time/dayTick';
import { gameTimeAt, toClock } from '../../systems/time/logic';
import { reject, succeed, type CommandOf, type Handler } from './types';

const FLAG_KEY = /^[a-z][a-zA-Z0-9_.]{0,63}$/;

function isFlagValue(value: unknown): boolean {
  return typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
}

export const setFlag: Handler<CommandOf<'world/setFlag'>> = (draft, cmd) => {
  if (!FLAG_KEY.test(cmd.key) || !isFlagValue(cmd.value)) return reject('error.invalidCommand');
  const previous = draft.world.flags[cmd.key];
  if (previous === cmd.value) return succeed();
  draft.world.flags[cmd.key] = cmd.value;
  return succeed([{ type: 'world/flagChanged', by: cmd.by, key: cmd.key, value: cmd.value, previous }]);
};

export const syncClock: Handler<CommandOf<'world/syncClock'>> = (draft, cmd) => {
  if (!Number.isFinite(cmd.nowMs)) return reject('error.invalidCommand');
  const next = toClock(gameTimeAt(cmd.nowMs));
  const prev = draft.world.clock;
  const newDay = prev.day !== next.day || prev.season !== next.season || prev.year !== next.year;
  if (!newDay && prev.minute === next.minute) return succeed();
  draft.world.clock = next;
  return succeed(newDay && cmd.quiet !== true ? [{ type: 'world/dayStarted', day: next.day, season: next.season, year: next.year }] : []);
};

export const dayTick: Handler<CommandOf<'world/dayTick'>> = (draft, cmd) => {
  if (!Number.isFinite(cmd.nowMs)) return reject('error.invalidCommand');
  const today = gameTimeAt(cmd.nowMs).dayIndex;
  const last = draft.world.lastTickDay;
  if (last !== null && today <= last) return succeed();
  const plan = planDayTicks(last, today);
  const events = runDayTicks(draft, plan.days);
  draft.world.lastTickDay = today;
  return succeed(plan.days.length > 0 ? [...events, { type: 'world/dayTicked', days: plan.days, skipped: plan.skipped }] : []);
};
