/* WBGT reading and work-rest guidance. Pure functions, shared by the engine, the sensor gateway and the UI.
   The WBGT values themselves come from the weather by the Liljegren method (./weather-wbgt.ts). */
import type { Tone } from '@/lib/data';

/** Outdoor work is in the sun; indoor work and rest areas are in the shade. */
export type Exposure = 'sun' | 'shade';
/** Hourly WBGT, °C, from 00:00 on the first day. */
export interface HourlyWbgt { sun: number[]; shade: number[] }
/** Anything that carries hourly WBGT: the site forecast, or a test fixture. */
export interface WbgtHours { wbgt: HourlyWbgt }

/** Forecast WBGT for a fractional hour index, linearly interpolated so sensor readings drift smoothly. */
export function forecastWbgt(forecast: WbgtHours, hour: number, exposure: Exposure = 'sun'): number {
  const values = forecast.wbgt[exposure];
  const last = values.length - 1;
  const h = Math.min(Math.max(hour, 0), last);
  const lo = Math.floor(h), hi = Math.min(lo + 1, last), f = h - lo;
  return values[lo] * (1 - f) + values[hi] * f;
}

/** `work` is minutes of work per hour; the rest of the hour is rest in shade. */
export interface WorkRest { min: number; label: string; short: string; work: number; tone: Tone }

/** ACGIH TLV bands for moderate work by acclimatised workers. Lower bound in °C WBGT. */
export const WORK_REST: WorkRest[] = [
  { min: -Infinity, label: 'Continuous work', short: 'Normal', work: 60, tone: 'low' },
  { min: 28, label: '45 min work · 15 min rest', short: '45 / 15', work: 45, tone: 'watch' },
  { min: 29, label: '30 min work · 30 min rest', short: '30 / 30', work: 30, tone: 'watch' },
  { min: 30, label: '15 min work · 45 min rest', short: '15 / 45', work: 15, tone: 'act' },
  { min: 31, label: 'Stop non-essential work', short: 'Stop', work: 0, tone: 'act' },
];

export function workRest(wbgt: number): WorkRest {
  return [...WORK_REST].reverse().find((b) => wbgt >= b.min) ?? WORK_REST[0];
}

/** The next band up from a reading, or undefined above the last limit. */
export const nextBand = (wbgt: number): WorkRest | undefined => WORK_REST.find((b) => b.min > wbgt);

/** Hour index of the hottest forecast WBGT among `hours`. */
export function hottestHour(forecast: WbgtHours, hours: number[], exposure: Exposure = 'sun'): number {
  return hours.reduce((m, h) => (forecastWbgt(forecast, h, exposure) > forecastWbgt(forecast, m, exposure) ? h : m));
}

/** Hour index of a day's hottest forecast WBGT. */
export const peakHour = (forecast: WbgtHours, day: number, exposure: Exposure = 'sun'): number =>
  hottestHour(forecast, Array.from({ length: 24 }, (_, h) => day * 24 + h), exposure);

/** WBGT to the 0.1 °C it is shown at, so a band is always judged on the number people see. */
export const roundWbgt = (v: number): number => Math.round(v * 10) / 10;
export const fmtWbgt = (v: number): string => v.toFixed(1);
export const fmtHour = (h: number): string => `${String(Math.floor(h) % 24).padStart(2, '0')}:00`;
