import type { JSX } from 'preact';
import type { Glyph } from './weather';

const RAYS = 'M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6M5.1 5.1l1.8 1.8M17.1 17.1l1.8 1.8M5.1 18.9l1.8-1.8M17.1 6.9l1.8-1.8';
const CLOUD = 'M7.6 20h9.8a3.5 3.5 0 0 0 .5-7 4.8 4.8 0 0 0-9.3 1.1 2.95 2.95 0 0 0-1 5.9z';
const CLOUD_HIGH = 'M7.6 15.5h9.8a3.5 3.5 0 0 0 .5-7 4.8 4.8 0 0 0-9.3 1.1 2.95 2.95 0 0 0-1 5.9z';
const MOON = 'M15.5 3.5a8.6 8.6 0 1 0 5 13.2 7 7 0 0 1-5-13.2z';
const MOON_PEEK = 'M10.5 3.6a5.2 5.2 0 1 0 3.4 8.8 4.2 4.2 0 0 1-3.4-8.8z';

const Cloud = ({ d = CLOUD, fill = '#fff' }: { d?: string; fill?: string }) => (
  <path d={d} fill={fill} stroke="#9fb0c4" stroke-width="1.3" />
);

const SHAPES: Record<Glyph, () => JSX.Element> = {
  sun: () => (
    <>
      <path d={RAYS} stroke="#f2a01e" stroke-width="2" stroke-linecap="round" />
      <circle cx="12" cy="12" r="5" fill="#ffd54a" stroke="#f2a01e" stroke-width="1" />
    </>
  ),
  moon: () => <path d={MOON} fill="#fff1b8" stroke="#c9a94e" stroke-width="1.2" />,
  cloudSun: () => (
    <>
      <circle cx="9" cy="9.2" r="4.2" fill="#ffd54a" stroke="#f2a01e" stroke-width="1" />
      <Cloud />
    </>
  ),
  cloudMoon: () => (
    <>
      <path d={MOON_PEEK} fill="#fff1b8" stroke="#c9a94e" stroke-width="1" />
      <Cloud fill="#eef2f8" />
    </>
  ),
  rain: () => (
    <>
      <Cloud d={CLOUD_HIGH} fill="#eef2f8" />
      <path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3" stroke="#4f9fe0" stroke-width="1.8" stroke-linecap="round" />
    </>
  ),
  storm: () => (
    <>
      <Cloud d={CLOUD_HIGH} fill="#d9dfe8" />
      <path d="M13 15.5l-3 4.2h2.6l-1.2 3.6 4-5h-2.6l1.4-2.8z" fill="#ffc93c" stroke="#d9901a" stroke-width="0.8" stroke-linejoin="round" />
    </>
  ),
  fog: () => <path d="M4 8h13M6 12h14M4 16h12M7 20h10" stroke="#8a9bb0" stroke-width="2" stroke-linecap="round" />,
  windy: () => (
    <path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7" fill="none" stroke="#6f97bb" stroke-width="2" stroke-linecap="round" />
  ),
  snow: () => (
    <>
      <Cloud d={CLOUD_HIGH} fill="#eef2f8" />
      <g fill="#8cc2ec">
        <circle cx="9" cy="19.5" r="1.3" />
        <circle cx="13" cy="21" r="1.3" />
        <circle cx="17" cy="19.5" r="1.3" />
      </g>
    </>
  ),
};

export function WeatherIcon({ glyph }: { glyph: Glyph }) {
  const Shape = SHAPES[glyph];
  return (
    <svg class="clock-weather" viewBox="0 0 24 24" aria-hidden="true" data-glyph={glyph} data-testid="clock-weather">
      <Shape />
    </svg>
  );
}
