export const DOWNLOAD = {
  cache: 'bb-aset',
  concurrency: 4,
  retries: 2,
  backoffMs: 500,
  workerWaitMs: 8000,
  later: [/^audio\/music\/(?!title\.)/, /^world\/[a-z0-9_]+\//],
  budgetMb: { low: 20, balanced: 40, high: 60 },
} as const;
