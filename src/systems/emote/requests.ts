import type { EmoteId } from '../../entities/player/pose';

export type EmoteRequest = { type: 'toggle' } | { type: 'close' } | { type: 'play'; id: EmoteId };

const queue: EmoteRequest[] = [];

export const requestEmote = (r: EmoteRequest): void => {
  queue.push(r);
};

export const drainEmoteRequests = (): EmoteRequest[] => queue.splice(0, queue.length);
