import { SKY } from '../../config/lighting';
import type { Weather } from '../../systems/weather/logic';

export type Glyph = 'sun' | 'moon' | 'cloudSun' | 'cloudMoon' | 'rain' | 'storm' | 'fog' | 'windy' | 'snow';

export interface SunPath {
  sunrise: number;
  sunset: number;
}

export function isNight(minuteOfDay: number, path: SunPath = SKY.path): boolean {
  const hour = (((minuteOfDay / 60) % 24) + 24) % 24;
  return hour < path.sunrise || hour >= path.sunset;
}

export function weatherGlyph(weather: Weather, minuteOfDay: number, path: SunPath = SKY.path): Glyph {
  const night = isNight(minuteOfDay, path);
  if (weather === 'sunny') return night ? 'moon' : 'sun';
  if (weather === 'cloudy') return night ? 'cloudMoon' : 'cloudSun';
  return weather;
}
