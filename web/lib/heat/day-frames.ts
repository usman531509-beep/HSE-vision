/* "Play the day": the site at any moment of today or tomorrow, from the forecast alone. Each area's WBGT, risk score
   and whether it crosses the alarm line, plus where the sun stands, so the 3D view can replay the day hour by hour. */
import { ALARM_FROM } from './alarms';
import { areas, jobs, SHIFT_HOURS, SHIFTS, type DayIndex, type Shift } from './data';
import { exposureOf, scoreFrom } from './engine';
import type { WeatherSeries } from './outlook/series';
import type { SiteForecast } from './site';
import { sunPosition, type SunPosition } from './solar';
import { forecastWbgt } from './wbgt';

const HOUR_MS = 3_600_000;
export const DAY_HOURS = 24;

export interface AreaAt { zone: string; wbgt: number; score: number; alarm: boolean }
export interface DayFrame { hour: number; areas: AreaAt[]; sunWbgt: number; sun: SunPosition }

/** The shift working at an hour of the day; the night shift runs over midnight. */
export const shiftAt = (hour: number): Shift =>
  SHIFTS.find((s) => (((hour - s.start) % DAY_HOURS) + DAY_HOURS) % DAY_HOURS < SHIFT_HOURS) ?? SHIFTS[0];

/** The site at `hour` (fractional, 0 to 24) of plan day `day`. Forecast WBGT is interpolated, so playback moves smoothly. */
export function frameAt(site: SiteForecast, series: Pick<WeatherSeries, 'lat' | 'lon' | 'utcOffset'>, day: DayIndex, hour: number): DayFrame {
  const h = day * DAY_HOURS + hour;
  const shift = shiftAt(hour);
  const frameAreas = areas.map((area) => {
    const wbgt = forecastWbgt(site, h, exposureOf(area)) + area.offset;
    const here = jobs.filter((j) => j.area === area.zone && j.day === day && j.shift === shift.id);
    return { zone: area.zone, wbgt, score: scoreFrom(area, wbgt, here).score, alarm: wbgt >= ALARM_FROM };
  });
  // Midnight on the site clock, as a UTC instant: the forecast's hour 0.
  const midnightUtc = Date.parse(`${site.start}T00:00:00Z`) - series.utcOffset * 1000;
  return { hour, areas: frameAreas, sunWbgt: forecastWbgt(site, h, 'sun'), sun: sunPosition(series.lat, series.lon, midnightUtc + h * HOUR_MS) };
}
