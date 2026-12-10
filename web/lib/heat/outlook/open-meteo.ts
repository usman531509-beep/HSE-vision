/* Live site weather from Open-Meteo (free, no key). Server-side only: one cached fetch serves every viewer,
   and the browser only ever talks to the app's own route. */
import { cacheLife } from 'next/cache';
import { z } from 'zod';
import { CALIBRATION_DAYS, OUTLOOK_DAYS, SITE_LOCATION } from './config';
import { weatherSeries, type WeatherSeries } from './series';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
/** Give up on a slow reply rather than hold the request open. */
const TIMEOUT_MS = 8000;
/** Everything Liljegren WBGT needs: heat, moisture, wind, pressure and sunshine. */
const FIELDS = ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'surface_pressure', 'shortwave_radiation', 'direct_radiation'] as const;

const numbers = z.array(z.number());
const block = {
  temperature_2m: z.number(),
  relative_humidity_2m: z.number(),
  wind_speed_10m: z.number(),
  surface_pressure: z.number(),
  shortwave_radiation: z.number(),
  direct_radiation: z.number(),
};
const reply = z.object({
  utc_offset_seconds: z.number(),
  current: z.object({ time: z.string(), ...block }),
  hourly: z.object({
    time: z.array(z.string()).min(24),
    ...Object.fromEntries(FIELDS.map((f) => [f, numbers])) as Record<(typeof FIELDS)[number], typeof numbers>,
  }),
});

/** Cached for hours: Open-Meteo refreshes its models about hourly, and the 15-minute "current" block is close enough. */
export async function fetchSiteWeather(): Promise<WeatherSeries> {
  'use cache';
  cacheLife('hours');
  return load(0, OUTLOOK_DAYS);
}

/** The past CALIBRATION_DAYS and today, as the model saw them, to compare with what the sensors measured. */
export async function fetchPastWeather(): Promise<WeatherSeries> {
  'use cache';
  cacheLife('hours');
  return load(CALIBRATION_DAYS, 1);
}

async function load(pastDays: number, forecastDays: number): Promise<WeatherSeries> {
  const query = new URLSearchParams({
    latitude: String(SITE_LOCATION.lat),
    longitude: String(SITE_LOCATION.lon),
    hourly: FIELDS.join(','),
    current: FIELDS.join(','),
    wind_speed_unit: 'ms',
    past_days: String(pastDays),
    forecast_days: String(forecastDays),
    timezone: SITE_LOCATION.timeZone,
  });
  const res = await fetch(`${ENDPOINT}?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`);
  const { utc_offset_seconds, current: c, hourly: h } = reply.parse(await res.json());
  return weatherSeries.parse({
    start: h.time[0].slice(0, 10),
    utcOffset: utc_offset_seconds,
    lat: SITE_LOCATION.lat,
    lon: SITE_LOCATION.lon,
    temp: h.temperature_2m,
    rh: h.relative_humidity_2m,
    wind: h.wind_speed_10m,
    pressure: h.surface_pressure,
    solar: h.shortwave_radiation,
    direct: h.direct_radiation,
    current: {
      time: c.time, temp: c.temperature_2m, rh: c.relative_humidity_2m, wind: c.wind_speed_10m,
      pressure: c.surface_pressure, solar: c.shortwave_radiation, direct: c.direct_radiation,
    },
    place: SITE_LOCATION.place,
    issued: new Date().toISOString(),
  });
}
