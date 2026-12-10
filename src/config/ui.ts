export const FONT = {
  title: 'Press Start 2P',
} as const;

export const FONTS_TO_PRELOAD = [`16px "${FONT.title}"`, '800 16px "Nunito"', '700 16px "Fredoka"'];

export const FONT_LOAD_TIMEOUT_MS = 3000;

export const LOGO = {
  src: '/assets/ui/logo.webp',
  width: 960,
  height: 747,
} as const;

export const TOAST = {
  maxVisible: 3,
  durationMs: 3500,
} as const;

export const DAY_SUMMARY = {
  durationMs: 8000,
} as const;
