import { rawContent } from '../../content';
import { avatarPaletteSchema, type AvatarPalette } from './schema';

export const avatarPalette = (): AvatarPalette => avatarPaletteSchema.parse(rawContent['avatar-palette.json']);
