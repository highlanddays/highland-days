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

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const fit = z.object({ at: vec3, scale: z.number().positive(), turn: vec3.optional() });

export const ACCESSORY_SLOTS = ['head', 'face', 'hair'] as const;
export type AccessorySlot = (typeof ACCESSORY_SLOTS)[number];

const accessory = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  model: z.string().regex(/^accessories\/[a-z0-9-]+$/),
  slot: z.enum(ACCESSORY_SLOTS),
  fit: z.object({ male: fit, female: fit }),
});

export const accessoriesSchema = z
  .object({ accessories: z.array(accessory).min(1) })
  .refine((a) => new Set(a.accessories.map((x) => x.id)).size === a.accessories.length, { message: 'id aksesori harus unik' });

export type Accessory = z.infer<typeof accessory>;
export type AccessoryFit = z.infer<typeof fit>;
export type Accessories = z.infer<typeof accessoriesSchema>;

export function wearable(list: readonly Accessory[], ids: readonly string[]): Accessory[] {
  const taken = new Set<AccessorySlot>();
  const out: Accessory[] = [];
  for (const id of ids) {
    const item = list.find((a) => a.id === id);
    if (!item || taken.has(item.slot)) continue;
    taken.add(item.slot);
    out.push(item);
  }
  return out;
}
