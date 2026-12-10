import { WEATHER } from '../../config/balance';
import { nextFloat } from '../../core/rng';
import type { GameState, Season } from '../../core/state';

export const WEATHER_KINDS = ['sunny', 'cloudy', 'rain', 'storm', 'fog', 'windy', 'snow'] as const;
export type Weather = (typeof WEATHER_KINDS)[number];

export type WeatherRules = typeof WEATHER;

export interface WeatherOptions {
  isFestival?: (dayIndex: number) => boolean;
  rules?: WeatherRules;
}

export interface DayRef {
  dayIndex: number;
  season: Season;
}

export interface Forecast {
  dayIndex: number;
  today: Weather;
  tomorrow: Weather;
}

export function dayRoll(seed: number, dayIndex: number): number {
  const mixed = (Math.imul(seed >>> 0, 0x9e3779b1) ^ Math.imul(dayIndex | 0, 0x85ebca6b)) >>> 0;
  return nextFloat(nextFloat(mixed)[1])[0];
}

export function pickWeather(roll: number, season: Season, rules: WeatherRules = WEATHER): Weather {
  const chances = rules.chances[season];
  const total = WEATHER_KINDS.reduce((sum, kind) => sum + chances[kind], 0);
  let left = roll * total;
  for (const kind of WEATHER_KINDS) {
    left -= chances[kind];
    if (left < 0) return kind;
  }
  return 'sunny';
}

export function weatherFor(seed: number, day: DayRef, options: WeatherOptions = {}): Weather {
  const rules = options.rules ?? WEATHER;
  if (options.isFestival?.(day.dayIndex) === true) return rules.festival;
  return pickWeather(dayRoll(seed, day.dayIndex), day.season, rules);
}

export const forecastFor = (seed: number, today: DayRef, tomorrow: DayRef, options: WeatherOptions = {}): Forecast => ({
  dayIndex: today.dayIndex,
  today: weatherFor(seed, today, options),
  tomorrow: weatherFor(seed, tomorrow, options),
});

export const weatherOn = (state: Pick<GameState, 'world'>, day: DayRef, options: WeatherOptions = {}): Weather =>
  state.world.weather?.dayIndex === day.dayIndex ? state.world.weather.today : weatherFor(state.world.seed, day, options);
