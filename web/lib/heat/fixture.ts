/* Test weather for the heat module: a full live-shaped series from a few numbers. Only tests import it. */
import type { WeatherSeries } from './outlook/series';

export interface FixtureOptions {
  start?: string;
  days?: number;
  /** °C, as a constant or per hour index. */
  temp?: number | ((hour: number) => number);
  rh?: number;
  /** W/m²; 0 keeps sun and shade WBGT equal, which makes expectations simple. */
  solar?: number;
  wind?: number;
}

/** Karachi-shaped series (UTC+5) with flat weather unless told otherwise. */
export function fixtureSeries({ start = '2026-06-01', days = 1, temp = 25, rh = 50, solar = 0, wind = 3 }: FixtureOptions = {}): WeatherSeries {
  const n = days * 24;
  const fill = (v: number): number[] => Array<number>(n).fill(v);
  const temps = Array.from({ length: n }, (_, h) => (typeof temp === 'function' ? temp(h) : temp));
  return {
    start,
    utcOffset: 5 * 3600,
    lat: 24.86,
    lon: 67.01,
    temp: temps,
    rh: fill(rh),
    wind: fill(wind),
    pressure: fill(1010),
    solar: fill(solar),
    direct: fill(solar * 0.8),
    current: { time: `${start}T12:00`, temp: temps[12 % n], rh, wind, pressure: 1010, solar, direct: solar * 0.8 },
    place: 'Karachi',
    issued: `${start}T00:00:00Z`,
  };
}
