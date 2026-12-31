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

export const SIM = { step: 1 / 60, maxSteps: 6, snap: 1 } as const;

export const PLAYER = {
  walkSpeed: 1.65,
  runSpeed: 4.2,
  edgeMargin: 0.35,
  turnDelay: 0.06,
  radius: 0.28,
  maxStep: 0.35,
  climbSlow: 0.9,
  climbProbe: 0.4,
  shallowTiles: 1,
  wadeFactor: 0.73,
  swimFactor: 0.87,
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
  soakPerHour: 30,
  sleepyBelow: 25,
  exhaustedWalk: 0.6,
  maxSettleMinutes: 30,
} as const;

export const TEST_WORLD = { seed: 21 } as const;

export const WEATHER = {
  chances: {
    spring: { sunny: 45, cloudy: 20, rain: 25, storm: 3, fog: 5, windy: 2, snow: 0 },
    summer: { sunny: 55, cloudy: 15, rain: 15, storm: 8, fog: 0, windy: 7, snow: 0 },
    autumn: { sunny: 35, cloudy: 25, rain: 25, storm: 5, fog: 5, windy: 5, snow: 0 },
    winter: { sunny: 25, cloudy: 25, rain: 10, storm: 0, fog: 10, windy: 0, snow: 30 },
  },
  festival: 'sunny',
} as const;
