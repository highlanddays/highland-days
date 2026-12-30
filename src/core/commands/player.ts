import type { Draft } from 'immer';
import { settleNeeds } from '../../systems/needs/logic';
import { gameMinutesAt } from '../../systems/time/logic';
import { PLAYER_IDS, type GameState, type PlayerId, type PlayerState } from '../state';
import { reject, succeed, type CommandOf, type Handler, type HandlerOutcome } from './types';

function settle(player: Draft<PlayerState>, nowMs: number): void {
  const next = settleNeeds(player.needs, gameMinutesAt(nowMs));
  player.needs.energy = next.energy;
  player.needs.settledMinute = next.settledMinute;
}

function rest(draft: Draft<GameState>, by: PlayerId, nowMs: number, sleeping: boolean): HandlerOutcome {
  if (!PLAYER_IDS.includes(by) || !Number.isFinite(nowMs)) return reject('error.invalidCommand');
  const player = draft.players[by];
  settle(player, nowMs);
  if (player.needs.sleeping === sleeping) return succeed();
  player.needs.sleeping = sleeping;
  return succeed([{ type: 'player/sleepChanged', by, sleeping }]);
}

export const settlePlayerNeeds: Handler<CommandOf<'player/settleNeeds'>> = (draft, cmd) => {
  if (!Number.isFinite(cmd.nowMs)) return reject('error.invalidCommand');
  for (const id of PLAYER_IDS) settle(draft.players[id], cmd.nowMs);
  return succeed();
};

export const sleep: Handler<CommandOf<'player/sleep'>> = (draft, cmd) => rest(draft, cmd.by, cmd.nowMs, true);

export const wake: Handler<CommandOf<'player/wake'>> = (draft, cmd) => rest(draft, cmd.by, cmd.nowMs, false);

export const soak: Handler<CommandOf<'player/soak'>> = (draft, { by, nowMs, soaking }) => {
  if (!PLAYER_IDS.includes(by) || !Number.isFinite(nowMs) || typeof soaking !== 'boolean') return reject('error.invalidCommand');
  const player = draft.players[by];
  settle(player, nowMs);
  if (player.needs.soaking === soaking) return succeed();
  player.needs.soaking = soaking;
  return succeed([{ type: 'player/soakChanged', by, soaking }]);
};
