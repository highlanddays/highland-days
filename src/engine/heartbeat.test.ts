import { describe, expect, it } from 'vitest';
import { MANUAL_HEARTBEAT, heartbeatDue } from './heartbeat';

describe('detak render saat jam manual', () => {
  it('GPU cepat: detak tiap 0,5 dtk', () => {
    expect(heartbeatDue(1000 + MANUAL_HEARTBEAT.minMs - 1, 1000, 16)).toBe(false);
    expect(heartbeatDue(1000 + MANUAL_HEARTBEAT.minMs, 1000, 16)).toBe(true);
  });

  it('GPU lambat (frame 3 dtk): detak menunggu beberapa kali lama frame supaya GPU tidak terus menggambar frame yang sama', () => {
    const wait = 3000 * MANUAL_HEARTBEAT.frames;
    expect(heartbeatDue(wait - 1, 0, 3000)).toBe(false);
    expect(heartbeatDue(wait, 0, 3000)).toBe(true);
  });
});
