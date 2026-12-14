import { z } from 'zod';
import { idListSchema } from '../../content/schema';
import { MOODS } from '../../entities/player/face';
import { EMOTE_IDS } from '../../entities/player/pose';

export const MAX_EMOTES = 4;

const emoteSchema = z.object({
  id: z.enum(EMOTE_IDS),
  label: z.string().regex(/^emote\.[a-z]+$/),
  mood: z.enum(MOODS),
  length: z.number().min(0.5).max(6),
});

export const emoteFileSchema = z.object({ emotes: idListSchema(emoteSchema).min(1).max(MAX_EMOTES) });

export type EmoteDef = z.infer<typeof emoteSchema>;
