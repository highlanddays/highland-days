import { z } from 'zod';
import { idListSchema } from '../../content/schema';
import { AVATAR_REGIONS } from '../../entities/player/appearance';
import { DIRECTIONS } from '../../entities/player/logic';

const npcSchema = z.object({
  id: z.string().regex(/^npc_[a-z_]+$/),
  name: z.string().min(1).max(24),
  body: z.enum(['female', 'male']),
  area: z.string().min(1),
  anchor: z.string().regex(/^[a-z0-9_]+$/),
  offset: z.tuple([z.number().min(-4).max(4), z.number().min(-4).max(4)]).default([0, 0]),
  facing: z.enum(DIRECTIONS),
  colors: z.partialRecord(z.enum(AVATAR_REGIONS), z.string().regex(/^[a-z0-9-]+$/)),
  model: z
    .string()
    .regex(/^npc-[a-z-]+$/)
    .optional(),
  height: z.number().min(0.9).max(1.7).optional(),
});

export const npcFileSchema = z.object({ npcs: idListSchema(npcSchema).min(1) });

export type NpcDef = z.infer<typeof npcSchema>;
