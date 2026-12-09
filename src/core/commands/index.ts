import type { HandlerMap } from './types';
import { setFlag, syncClock } from './world';

export const HANDLERS: HandlerMap = {
  'world/setFlag': setFlag,
  'world/syncClock': syncClock,
};

export { CommandDispatcher, type StateListener } from './dispatcher';
export * from './types';
