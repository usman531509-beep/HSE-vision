/* The site's live clock and the forecast the engine plans from: the shared live weather series, cut to start at
   00:00 today in the site's own time zone, plus the hour "now" falls on. One value feeds the engine, the sensor
   gateway and every card, so they can never disagree about the time or the weather. */
import { fmtClock } from './dates';
import { SITE_LOCATION } from './outlook/config';
import type { AlarmHistory } from './history';
import type { Conditions, WeatherSeries } from './outlook/series';
import type { Exposure, HourlyWbgt } from './wbgt';
import { currentWbgt, wbgtHours } from './weather-wbgt';

/** Today and tomorrow: the shift plan and the briefing look two days ahead. */
export const PLAN_HOURS = 48;
const DAY_MS = 86_400_000;

export interface SiteForecast {
  /** Site-local date of hour 0 (today), YYYY-MM-DD. */
  start: string;
  /** Hourly WBGT in sun and shade, PLAN_HOURS long from 00:00 today. */
  wbgt: HourlyWbgt;
  /** The latest 15-minute conditions and the WBGT they give. */
  current: Conditions & { time: string; wbgt: Record<Exposure, number> };
  /** Hours since 00:00 today, site time, with minutes and seconds as the fraction. */
  now: number;
  /** When the forecast was fetched, ISO time. */
  issued: string;
  place: string;
  /** Real heat alarms per area over the past year, for the history part of each score. Added by the heat tab once
      loaded from heat.db; missing until then, and then only last summer's baseline counts. */
  alarms?: AlarmHistory;
}

const CLOCK_PARTS: Intl.DateTimeFormatOptions = {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
};

/** Site-local date and hour of an instant. Intl does the zone maths, so a site in a daylight-saving zone works too. */
export function siteClock(ms: number, timeZone: string = SITE_LOCATION.timeZone): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { ...CLOCK_PARTS, timeZone }).formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? '0';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    hour: Number(part('hour')) + Number(part('minute')) / 60 + Number(part('second')) / 3600,
  };
}

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

type Solved = Pick<SiteForecast, 'wbgt' | 'current'>;
/** The WBGT solves depend only on the series and the day, not the minute; the clock re-reads every 30 s and the gateway every tick. */
const solved = new WeakMap<WeatherSeries, Map<number, Solved>>();

function solve(series: WeatherSeries, skip: number): Solved {
  const days = solved.get(series) ?? new Map<number, Solved>();
  solved.set(series, days);
  const hit = days.get(skip);
  if (hit) return hit;
  const fresh: Solved = { wbgt: wbgtHours(series, skip, PLAN_HOURS), current: { ...series.current, wbgt: currentWbgt(series) } };
  days.set(skip, fresh);
  return fresh;
}

/**
 * Today and tomorrow from the live series, as seen at `ms`. A cached series fetched before midnight still starts
 * yesterday, so it is cut forward to today rather than shifting every hour by a day.
 */
export function siteForecast(series: WeatherSeries, ms: number): SiteForecast {
  const { date, hour } = siteClock(ms);
  const skip = daysBetween(series.start, date) * 24;
  if (skip < 0 || series.temp.length - skip < PLAN_HOURS) {
    throw new Error(`The site forecast from ${series.start} does not cover ${date} and the day after`);
  }
  return {
    start: date,
    ...solve(series, skip),
    now: hour,
    issued: series.issued,
    place: series.place,
  };
}

/** An ISO instant as HH:MM on the site's own clock, since that is the time the crews read. */
export const siteTime = (iso: string): string => fmtClock(siteClock(Date.parse(iso)).hour);

/** One hourly field of the live series for today, 00:00 to 23:00, site time. */
export function todaySeries(series: WeatherSeries, site: Pick<SiteForecast, 'start'>, field: 'temp' | 'rh' | 'wind' | 'solar'): number[] {
  const from = daysBetween(series.start, site.start) * 24;
  return series[field].slice(from, from + 24);
}
