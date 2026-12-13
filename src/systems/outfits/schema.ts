import { z } from 'zod';
import { AVATAR_REGIONS, type AvatarRegion } from '../../entities/player/appearance';

const hex = z.string().regex(/^#[0-9a-f]{6}$/);
const swatch = z.object({ id: z.string().regex(/^[a-z0-9-]+$/), color: hex });

export const avatarPaletteSchema = z
  .object({ regions: z.record(z.enum(AVATAR_REGIONS), z.array(swatch).min(3)) })
  .refine((p) => Object.values(p.regions).every((list) => new Set(list.map((s) => s.id)).size === list.length), {
    message: 'id warna dalam satu bagian harus unik',
  });

export type AvatarPalette = z.infer<typeof avatarPaletteSchema>;
export type Swatch = z.infer<typeof swatch>;

export const swatchesOf = (palette: AvatarPalette, region: AvatarRegion): readonly Swatch[] => palette.regions[region];
