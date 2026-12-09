import type { HandlerMap } from './types';
import { dayTick, setFlag, syncClock } from './world';

export const HANDLERS: HandlerMap = {
  'world/setFlag': setFlag,
  'world/syncClock': syncClock,
  'world/dayTick': dayTick,
};

export { CommandDispatcher, type StateListener } from './dispatcher';
export * from './types';
