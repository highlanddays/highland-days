export type AvatarBody = 'female' | 'male';

export const AVATAR_REGIONS = ['hair', 'skin', 'top', 'outer', 'bottom', 'bag', 'accent', 'socks', 'shoes'] as const;
export type AvatarRegion = (typeof AVATAR_REGIONS)[number];
export type RegionColors = Partial<Record<AvatarRegion, string>>;

export interface Appearance {
  body: AvatarBody;
  colors: RegionColors;
  model?: string;
  height?: number;
}

export type AvatarModel = Pick<Appearance, 'body' | 'model'>;

export const APPEARANCE: Record<'A' | 'B', Appearance> = {
  A: { body: 'male', colors: {} },
  B: { body: 'female', colors: {} },
};
