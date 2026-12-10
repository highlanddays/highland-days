export const TIME = {
  epochMs: Date.UTC(2026, 0, 5, 0, 0, 0),
  msPerGameMinute: 2500,
  minutesPerDay: 24 * 60,
  dayStartMinute: 6 * 60,
  daysPerWeek: 7,
  daysPerSeason: 28,
  seasonsPerYear: 4,
  uiTickMinutes: 10,
  clockSamples: 5,
} as const;

export const DAY_TICK = {
  maxCatchUpDays: 7,
} as const;

export const ECONOMY = {
  startWallet: 0,
} as const;

export const RELATIONSHIP = {
  startFriendship: 0,
  startRomance: 0,
  meterMax: 100,
} as const;

export const PLAYER = {
  walkSpeed: 3.2,
  runSpeed: 5.6,
  edgeMargin: 0.35,
  turnDelay: 0.06,
  radius: 0.28,
  maxStep: 0.35,
  climbSlow: 0.9,
  climbProbe: 0.4,
  shallowTiles: 1,
  wadeFactor: 0.5,
  swimFactor: 0.6,
  jumpTime: 0.55,
  jumpHeight: 0.6,
  ledge: 0.85,
  ledgeProbe: 0.6,
} as const;

export const ENERGY = {
  max: 100,
  drainPerHour: 4,
  lateFactor: 2.5,
  lateUntilMinute: 6 * 60,
  sleepPerHour: 60,
  sleepyBelow: 25,
  exhaustedWalk: 0.6,
  maxSettleMinutes: 30,
} as const;
