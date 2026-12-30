import type { Draft, Patch } from 'immer';
import type { I18nKey } from '../../content/i18n';
import type { GameEvent } from '../events';
import type { FlagValue, GameState, PlayerId } from '../state';

export interface SetFlagCommand {
  type: 'world/setFlag';
  by: PlayerId;
  key: string;
  value: FlagValue;
}

export interface SyncClockCommand {
  type: 'world/syncClock';
  nowMs: number;
  quiet?: boolean;
}

export interface DayTickCommand {
  type: 'world/dayTick';
  nowMs: number;
}

export interface SettleNeedsCommand {
  type: 'player/settleNeeds';
  nowMs: number;
}

export interface SleepCommand {
  type: 'player/sleep';
  by: PlayerId;
  nowMs: number;
}

export interface WakeCommand {
  type: 'player/wake';
  by: PlayerId;
  nowMs: number;
}

export interface SoakCommand {
  type: 'player/soak';
  by: PlayerId;
  nowMs: number;
  soaking: boolean;
}

export type Command = SetFlagCommand | SyncClockCommand | DayTickCommand | SettleNeedsCommand | SleepCommand | WakeCommand | SoakCommand;

export type CommandType = Command['type'];
export type CommandOf<T extends CommandType> = Extract<Command, { type: T }>;

export interface CommandResult {
  ok: boolean;
  reason?: I18nKey;
  events: GameEvent[];
}

export interface DispatchResult extends CommandResult {
  patches: Patch[];
  inversePatches: Patch[];
}

export type HandlerOutcome = { ok: true; events: GameEvent[] } | { ok: false; reason: I18nKey };

export type Handler<C extends Command> = (draft: Draft<GameState>, cmd: C) => HandlerOutcome;

export type HandlerMap = { [T in CommandType]: Handler<CommandOf<T>> };

export const succeed = (events: GameEvent[] = []): HandlerOutcome => ({ ok: true, events });
export const reject = (reason: I18nKey): HandlerOutcome => ({ ok: false, reason });
