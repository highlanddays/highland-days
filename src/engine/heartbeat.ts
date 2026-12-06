export const MANUAL_HEARTBEAT = { minMs: 500, frames: 4 } as const;

export const heartbeatDue = (now: number, drawn: number, cost: number): boolean =>
  now - drawn >= Math.max(MANUAL_HEARTBEAT.minMs, cost * MANUAL_HEARTBEAT.frames);
