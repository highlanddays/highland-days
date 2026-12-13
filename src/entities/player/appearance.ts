export type AvatarBody = 'female' | 'male';

export interface Appearance {
  body: AvatarBody;
  skin: string;
  hair: string;
  eyes: string;
}

export const APPEARANCE: Record<'A' | 'B', Appearance> = {
  A: { body: 'male', skin: '#f1d2b8', hair: '#2a211d', eyes: '#6a4b3c' },
  B: { body: 'female', skin: '#f7dcc8', hair: '#3a2822', eyes: '#74503f' },
};
