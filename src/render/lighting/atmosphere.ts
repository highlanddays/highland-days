import type { Rgb } from './agx';
import { wrapHour } from './logic';

export interface SkyParams {
  turbidity: number;
  rayleigh: number;
  mie: number;
  mieG: number;
}

export interface SunPath {
  sunrise: number;
  sunset: number;
  zenith: number;
  depth: number;
}

export type Vec3 = readonly [number, number, number];

const TOTAL_RAYLEIGH: Vec3 = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
const MIE_CONST: Vec3 = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];
const CUTOFF = 1.6110731556870734;
const STEEPNESS = 1.5;
const EE = 1000;
const RAYLEIGH_ZENITH = 8.4e3;
const MIE_ZENITH = 1.25e3;
const AMBIENT: Vec3 = [0, 0.0003, 0.00075];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const vec = (f: (i: 0 | 1 | 2) => number): Vec3 => [f(0), f(1), f(2)];

export function solarElevation(hour: number, path: SunPath): number {
  const day = path.sunset - path.sunrise;
  const t = wrapHour(hour - path.sunrise);
  return t <= day ? path.zenith * Math.sin((Math.PI * t) / day) : -path.depth * Math.sin((Math.PI * (t - day)) / (24 - day));
}

export function sunDirection(elevation: number, azimuth: number): Vec3 {
  const el = (elevation * Math.PI) / 180;
  const az = (azimuth * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

export function smoothstep(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

const sunIntensity = (cosZenith: number) => EE * Math.max(0, 1 - Math.exp(-(CUTOFF - Math.acos(clamp(cosZenith, -1, 1))) / STEEPNESS));

export function skyRadiance(direction: Vec3, sun: Vec3, p: SkyParams): Rgb {
  const fade = 1 - clamp(1 - Math.exp(sun[1] / 450000), 0, 1);
  const betaR = vec((i) => TOTAL_RAYLEIGH[i] * (p.rayleigh - (1 - fade)));
  const betaM = vec((i) => 0.434 * 0.2 * p.turbidity * 1e-17 * MIE_CONST[i] * p.mie);
  const sunE = sunIntensity(sun[1]);
  const zenith = Math.acos(Math.max(0, direction[1]));
  const inverse = 1 / (Math.cos(zenith) + 0.15 * (93.885 - (zenith * 180) / Math.PI) ** -1.253);
  const fex = vec((i) => Math.exp(-(betaR[i] * RAYLEIGH_ZENITH * inverse + betaM[i] * MIE_ZENITH * inverse)));
  const cos = direction[0] * sun[0] + direction[1] * sun[1] + direction[2] * sun[2];
  const rPhase = (3 / (16 * Math.PI)) * (1 + (cos * 0.5 + 0.5) ** 2);
  const g2 = p.mieG ** 2;
  const mPhase = (1 / (4 * Math.PI)) * ((1 - g2) / (1 - 2 * p.mieG * cos + g2) ** 1.5);
  const low = clamp((1 - sun[1]) ** 5, 0, 1);
  return vec((i) => {
    const ratio = (betaR[i] * rPhase + betaM[i] * mPhase) / (betaR[i] + betaM[i]);
    const lin = (sunE * ratio * (1 - fex[i])) ** 1.5 * (1 + ((sunE * ratio * fex[i]) ** 0.5 - 1) * low);
    return (lin + 0.1 * fex[i]) * 0.04 + AMBIENT[i];
  });
}

export function horizonRadiance(sun: Vec3, p: SkyParams, samples: number): Rgb {
  const sum = [0, 0, 0];
  for (let k = 0; k < samples; k++) {
    const a = (2 * Math.PI * k) / samples;
    const c = skyRadiance([Math.cos(a), 0, Math.sin(a)], sun, p);
    for (const i of [0, 1, 2] as const) sum[i] = (sum[i] ?? 0) + c[i] / samples;
  }
  return [sum[0] ?? 0, sum[1] ?? 0, sum[2] ?? 0];
}
