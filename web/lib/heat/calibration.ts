/* Learns each area's own heat from its sensors: the typical gap between what the sensors measured and the
   forecast WBGT for the same hour (shade indoors, sun outdoors). The median keeps a hot-spot test or a door left
   open from dragging the answer. Pure, so it is tested without a database or network. */
import { z } from 'zod';
import { areas, wbgtSensors } from './data';
import { exposureOf } from './engine';
import type { WeatherSeries } from './outlook/series';
import { forecastWbgt } from './wbgt';
import { wbgtHours } from './weather-wbgt';

export const CALIBRATION_API = '/api/heat/calibration';
/** Fewer hours than this and no offset is offered at all. */
export const MIN_HOURS = 6;
/** Under three days of data the offset is shown as provisional: one weather pattern is not a season. */
export const SETTLED_HOURS = 72;

const HOUR_MS = 3_600_000;

export const areaCalibration = z.object({
  zone: z.string(),
  /** The offset the engine uses now. */
  current: z.number(),
  /** Median gap, °C, once there are MIN_HOURS of readings. */
  measured: z.number().optional(),
  /** Half the middle 50% range of the gaps, °C: how steady the area is. */
  spread: z.number().optional(),
  hours: z.number(),
});
export type AreaCalibration = z.infer<typeof areaCalibration>;
export const calibrationReport = z.object({ areas: z.array(areaCalibration), source: z.enum(['simulated', 'gateway']) });
export type CalibrationReport = z.infer<typeof calibrationReport>;

/** Mean reading of one sensor over one UTC hour, `hour` as 'YYYY-MM-DDTHH'. */
export interface SensorHour { sensor: string; hour: string; wbgt: number }

const quantile = (sorted: number[], q: number): number => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
};

export function calibrate(hours: SensorHour[], series: WeatherSeries): AreaCalibration[] {
  const forecast = { wbgt: wbgtHours(series, 0, series.temp.length) };
  const day0 = Date.parse(`${series.start}T00:00:00Z`);
  // Site-local hour index of the middle of a UTC hour, on the series' own clock.
  const indexOf = (hour: string): number => (Date.parse(`${hour}:30:00Z`) + series.utcOffset * 1000 - day0) / HOUR_MS;
  const last = series.temp.length - 1;

  return areas.map((area) => {
    const ids = new Set(wbgtSensors.filter((s) => s.area === area.zone).map((s) => s.id));
    // One value per hour per area: the mean of its sensors, so an area with two sensors does not count twice.
    const byHour = new Map<string, number[]>();
    for (const h of hours) if (ids.has(h.sensor)) byHour.set(h.hour, [...(byHour.get(h.hour) ?? []), h.wbgt]);
    const gaps = [...byHour.entries()]
      .filter(([hour]) => indexOf(hour) >= 0 && indexOf(hour) <= last)
      .map(([hour, v]) => v.reduce((a, b) => a + b, 0) / v.length - forecastWbgt(forecast, indexOf(hour), exposureOf(area)))
      .sort((a, b) => a - b);
    const base = { zone: area.zone, current: area.offset, hours: gaps.length };
    if (gaps.length < MIN_HOURS) return base;
    return { ...base, measured: quantile(gaps, 0.5), spread: (quantile(gaps, 0.75) - quantile(gaps, 0.25)) / 2 };
  });
}
