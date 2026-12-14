import type { z } from 'zod';
import { dialogFileSchema } from '../systems/dialog/schema';
import { i18nSchema } from './i18n';
import { soundFileSchema } from '../systems/audio/schema';
import { flightSchema } from '../systems/cutscene/schema';
import { avatarPaletteSchema } from '../systems/outfits/schema';
import { emoteFileSchema } from '../systems/emote/schema';
import { npcFileSchema } from '../systems/npc/schema';

export type ContentRegistry = Readonly<Record<string, z.ZodType>>;

export const CONTENT_SCHEMAS: ContentRegistry = {
  'i18n/id.json': i18nSchema,
  'dialogs/papan.json': dialogFileSchema,
  'sounds.json': soundFileSchema,
  'title-flight.json': flightSchema,
  'avatar-palette.json': avatarPaletteSchema,
  'emotes.json': emoteFileSchema,
  'npcs/warga.json': npcFileSchema,
};
