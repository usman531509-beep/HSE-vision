/* The daily heat report: one site-local day's weather, sensor peaks, alarms with their escalation trail, and the
   briefing decisions, gathered from the heat database and the weather model. Server-only. */
import { ALARM_FROM, type Alarm } from '../../heat/alarms';
import { addDays } from '../../heat/dates';
import type { DecisionRecord } from '../../heat/decisions';
import { fetchPastWeather } from '../../heat/outlook/open-meteo';
import type { WeatherSeries } from '../../heat/outlook/series';
import { wbgtHours } from '../../heat/weather-wbgt';
import { alarmsOpenedBetween } from './alarms';
import { listDecisions } from './decisions';
import { sensorDay, type SensorDay } from './readings';

const DAY_MS = 86_400_000;
const HOURS = 24;

export interface WeatherDay { maxTemp: number; sun: { wbgt: number; hour: number }; shade: { wbgt: number; hour: number } }

export interface HeatReport {
  date: string;
  place: string;
  /** Undefined when the date is outside the weather model's window. */
  weather?: WeatherDay;
  sensors: SensorDay[];
  alarms: Alarm[];
  decisions: { id: string; ref: string; record: DecisionRecord }[];
}

const peakOf = (values: number[]): { wbgt: number; hour: number } => {
  const wbgt = Math.max(...values);
  return { wbgt, hour: values.indexOf(wbgt) };
};

function weatherDay(series: WeatherSeries, date: string): WeatherDay | undefined {
  const day = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${series.start}T00:00:00Z`)) / DAY_MS);
  if (day < 0 || (day + 1) * HOURS > series.temp.length) return undefined;
  const w = wbgtHours(series, day * HOURS, HOURS);
  return { maxTemp: Math.max(...series.temp.slice(day * HOURS, (day + 1) * HOURS)), sun: peakOf(w.sun), shade: peakOf(w.shade) };
}

/** Everything recorded for the site-local `date` (YYYY-MM-DD). Throws if the weather model cannot be reached. */
export async function buildReport(date: string): Promise<HeatReport> {
  const series = await fetchPastWeather();
  // The site's midnight to midnight, in UTC, which is how readings and alarms are stored.
  const from = new Date(Date.parse(`${date}T00:00:00Z`) - series.utcOffset * 1000).toISOString();
  const to = new Date(Date.parse(from) + DAY_MS).toISOString();
  const next = addDays(date, 1);
  const decisions = Object.entries(listDecisions(date).decisions)
    .filter(([id]) => id < next)
    .map(([id, record]) => ({ id, ref: id.split('|')[1] ?? id, record }));
  return {
    date,
    place: series.place,
    weather: weatherDay(series, date),
    sensors: sensorDay(from, to, ALARM_FROM),
    alarms: alarmsOpenedBetween(from, to),
    decisions,
  };
}
