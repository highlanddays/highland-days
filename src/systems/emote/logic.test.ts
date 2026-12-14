import { describe, expect, it } from 'vitest';
import emotes from '../../content/emotes.json';
import { isI18nKey } from '../../content/i18n';
import { hitsAvatar, startEmote, stepEmote } from './logic';
import { emoteFileSchema } from './schema';

const defs = emoteFileSchema.parse(emotes).emotes;

describe('emote dasar (P1B-08c2)', () => {
  it('data emote valid: melambai, mengangguk, menggeleng berlabel teks UI', () => {
    expect(defs.map((d) => d.id)).toEqual(['wave', 'nod', 'shake']);
    for (const d of defs) expect(isI18nKey(d.label)).toBe(true);
    expect(emoteFileSchema.safeParse({ emotes: [{ id: 'dance', label: 'emote.dance', mood: 'smile', length: 2 }] }).success).toBe(false);
    expect(emoteFileSchema.safeParse({ emotes: [defs[0], defs[0]] }).success).toBe(false);
  });

  it('emote berjalan sepanjang durasinya lalu selesai sendiri', () => {
    let play = startEmote(defs, 'nod');
    expect(play).toMatchObject({ id: 'nod', time: 0, mood: 'smile' });
    let frames = 0;
    while (play) {
      play = stepEmote(play, 0.1, true);
      frames++;
    }
    expect(frames).toBe(Math.ceil((defs[1]?.length ?? 0) / 0.1));
  });

  it('bergerak atau masuk dialog langsung membatalkan emote', () => {
    const play = startEmote(defs, 'wave');
    expect(stepEmote(play, 0.1, false)).toBeNull();
    expect(stepEmote(null, 0.1, true)).toBeNull();
  });

  it('ketukan kena karakter hanya di dalam siluetnya', () => {
    const feet = { x: 100, y: 200 };
    const head = { x: 100, y: 100 };
    expect(hitsAvatar({ x: 100, y: 150 }, feet, head, 0.6, 5)).toBe(true);
    expect(hitsAvatar({ x: 128, y: 150 }, feet, head, 0.6, 5)).toBe(true);
    expect(hitsAvatar({ x: 140, y: 150 }, feet, head, 0.6, 5)).toBe(false);
    expect(hitsAvatar({ x: 100, y: 80 }, feet, head, 0.6, 5)).toBe(false);
    expect(hitsAvatar({ x: 100, y: 210 }, feet, head, 0.6, 5)).toBe(false);
    expect(hitsAvatar({ x: 100, y: 150 }, feet, feet, 0.6, 5)).toBe(false);
  });
});
