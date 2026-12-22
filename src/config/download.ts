export const DOWNLOAD = {
  cache: 'bb-aset',
  concurrency: 4,
  retries: 2,
  backoffMs: 500,
  later: [
    /^audio\/music\/(?!title\.)/,
    /^audio\/(ambience\/sea|sfx\/surf-)/,
    /^world\/[a-z0-9_]+\//,
    /^models\/(kos|vehicles|interior|coast)\//,
  ],
  budgetMb: { low: 20, balanced: 43, high: 60 },
} as const;
