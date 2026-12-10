/* Sensor readings: the contract for the gateway that posts them to /api/heat/readings, and how the app treats them. */
import { z } from 'zod';
import { wbgtSensors } from './data';

export const READINGS_API = '/api/heat/readings';
/** Readings older than this are dropped from storage. */
export const RETENTION_DAYS = 14;
/** A real gateway reports about once a minute; a sensor silent for longer than this is shown as offline. */
export const OFFLINE_AFTER_MS = 10 * 60_000;
/** Most readings one request may carry, so a gateway catching up after an outage sends them in pages. */
export const MAX_BATCH = 500;

const SENSOR_IDS = wbgtSensors.map((s) => s.id) as [string, ...string[]];

export const readingInput = z.object({
  sensor: z.enum(SENSOR_IDS),
  /** When the sensor measured it, ISO 8601 with a time zone. */
  at: z.iso.datetime({ offset: true }),
  /** °C WBGT. Outside 0–60 is a broken sensor, not weather. */
  wbgt: z.number().min(0).max(60),
});
export const readingsBatch = z.object({ readings: z.array(readingInput).min(1).max(MAX_BATCH) });
export type ReadingInput = z.infer<typeof readingInput>;

/** Where live readings come from: the built-in simulator, or a real gateway posting to READINGS_API. */
export type SensorSource = 'simulated' | 'gateway';
