/* The live site weather the heat module predicts from. One schema checks it on both sides of the API:
   the server checks what it builds from Open-Meteo, the browser checks the app's own route. */
import { z } from 'zod';

const hourly = z.array(z.number());

/** Conditions at one moment: what WBGT needs. */
export const conditions = z.object({
  /** Air temperature, °C, and relative humidity, %. */
  temp: z.number(),
  rh: z.number(),
  /** Wind speed at 10 m, m/s. */
  wind: z.number(),
  /** Surface pressure, hPa. */
  pressure: z.number(),
  /** Global and direct horizontal irradiance, W/m². */
  solar: z.number(),
  direct: z.number(),
});
export type Conditions = z.infer<typeof conditions>;

export const weatherSeries = z
  .object({
    /** Site-local date of the first hour, YYYY-MM-DD. */
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** Site offset from UTC, seconds; places each hour in real time for the sun's position. */
    utcOffset: z.number(),
    lat: z.number(),
    lon: z.number(),
    /** Hourly values from 00:00 on `start`, as in `conditions`. Radiation is the mean over the hour before. */
    temp: hourly,
    rh: hourly,
    wind: hourly,
    pressure: hourly,
    solar: hourly,
    direct: hourly,
    /** The latest 15-minute conditions, with their site-local time (YYYY-MM-DDTHH:MM). */
    current: conditions.extend({ time: z.string() }),
    place: z.string(),
    /** When the forecast was fetched, ISO time. */
    issued: z.string(),
  })
  .refine(
    (s) => s.temp.length >= 24 && [s.rh, s.wind, s.pressure, s.solar, s.direct].every((a) => a.length === s.temp.length),
    'Every hourly field must cover the same whole days',
  );

export type WeatherSeries = z.infer<typeof weatherSeries>;
