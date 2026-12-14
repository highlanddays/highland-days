import type { Mood } from '../../entities/player/face';
import type { EmoteId } from '../../entities/player/pose';
import type { EmoteDef } from './schema';

export interface EmotePlay {
  id: EmoteId;
  time: number;
  length: number;
  mood: Mood;
}

export const startEmote = (defs: readonly EmoteDef[], id: EmoteId): EmotePlay | null => {
  const def = defs.find((d) => d.id === id);
  return def ? { id, time: 0, length: def.length, mood: def.mood } : null;
};

export const stepEmote = (play: EmotePlay | null, dt: number, ready: boolean): EmotePlay | null =>
  !play || !ready || play.time + dt >= play.length ? null : { ...play, time: play.time + dt };

export interface ScreenPoint {
  x: number;
  y: number;
}

export function hitsAvatar(tap: ScreenPoint, feet: ScreenPoint, head: ScreenPoint, aspect: number, pad: number): boolean {
  const height = Math.hypot(head.x - feet.x, head.y - feet.y);
  if (height <= 0) return false;
  const ux = (head.x - feet.x) / height;
  const uy = (head.y - feet.y) / height;
  const dx = tap.x - feet.x;
  const dy = tap.y - feet.y;
  const along = dx * ux + dy * uy;
  const across = Math.abs(dx * uy - dy * ux);
  return along >= -pad && along <= height + pad && across <= (height * aspect) / 2 + pad;
}
