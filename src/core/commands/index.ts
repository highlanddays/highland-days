import { settlePlayerNeeds, sleep, wake } from './player';
import type { HandlerMap } from './types';
import { dayTick, setFlag, syncClock } from './world';

export const HANDLERS: HandlerMap = {
  'world/setFlag': setFlag,
  'world/syncClock': syncClock,
  'world/dayTick': dayTick,
  'player/settleNeeds': settlePlayerNeeds,
  'player/sleep': sleep,
  'player/wake': wake,
};

export { CommandDispatcher, type StateListener } from './dispatcher';
export * from './types';
