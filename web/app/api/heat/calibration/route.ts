import { connection } from 'next/server';
import { calibrate } from '@/lib/heat/calibration';
import { CALIBRATION_DAYS } from '@/lib/heat/outlook/config';
import { fetchPastWeather } from '@/lib/heat/outlook/open-meteo';
import type { WeatherSeries } from '@/lib/heat/outlook/series';
import { hourlyMeans, sensorSource } from '@/lib/server/heat/readings';
import { heatHandler, problem } from '@/lib/server/heat/route';

const DAY_MS = 86_400_000;

/** Each area's offset as its sensors measured it, against the weather model for the same hours. */
export const GET = heatHandler(async () => {
  await connection();
  let past: WeatherSeries;
  try {
    past = await fetchPastWeather();
  } catch (err) {
    console.error('[heat calibration] past weather fetch failed:', err);
    return problem(502, 'Past weather is unavailable right now, so the sensors cannot be compared. Try again in a moment.');
  }
  const means = hourlyMeans(new Date(Date.now() - CALIBRATION_DAYS * DAY_MS).toISOString());
  return Response.json({ areas: calibrate(means, past), source: sensorSource() });
});
