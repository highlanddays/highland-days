import { settlePlayerNeeds, sleep, soak, wake } from './player';
import type { HandlerMap } from './types';
import { dayTick, setFlag, syncClock } from './world';

export const HANDLERS: HandlerMap = {
  'world/setFlag': setFlag,
  'world/syncClock': syncClock,
  'world/dayTick': dayTick,
  'player/settleNeeds': settlePlayerNeeds,
  'player/sleep': sleep,
  'player/wake': wake,
  'player/soak': soak,
};

export { CommandDispatcher, type StateListener } from './dispatcher';
export * from './types';
