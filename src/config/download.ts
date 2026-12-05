export const DOWNLOAD = {
  cache: 'bb-aset',
  concurrency: 4,
  retries: 2,
  backoffMs: 500,
  later: [/^audio\/music\/(?!title\.)/],
  budgetMb: { low: 20, balanced: 40, high: 60 },
} as const;
