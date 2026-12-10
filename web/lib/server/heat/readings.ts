/* Sensor readings in the heat database, and where live readings come from. Server-only. */
import { RETENTION_DAYS, type ReadingInput, type SensorSource } from '../../heat/readings';
import { heatDb, inTransaction, type Row } from './db';

const DAY_MS = 86_400_000;
const PRUNE_EVERY_MS = 3_600_000;
const pruned = globalThis as unknown as { heatReadingsPrunedAt?: number };

/** HEAT_SENSORS=gateway switches the page from the simulator to readings posted by a real gateway. */
export const sensorSource = (): SensorSource => (process.env.HEAT_SENSORS === 'gateway' ? 'gateway' : 'simulated');

/** Stores readings; a repeat of the same sensor and instant is ignored, so a gateway can safely resend. Returns how many were new. */
export function recordReadings(readings: ReadingInput[], source: SensorSource): number {
  const insert = heatDb().prepare('INSERT OR IGNORE INTO readings (sensor_id, at, wbgt, source) VALUES (?, ?, ?, ?)');
  const added = inTransaction(() => readings.reduce((n, r) => n + Number(insert.run(r.sensor, new Date(r.at).toISOString(), r.wbgt, source).changes), 0));
  prune();
  return added;
}

function prune(now = Date.now()): void {
  if (now - (pruned.heatReadingsPrunedAt ?? 0) < PRUNE_EVERY_MS) return;
  pruned.heatReadingsPrunedAt = now;
  heatDb().prepare('DELETE FROM readings WHERE at < ?').run(new Date(now - RETENTION_DAYS * DAY_MS).toISOString());
}

export interface StoredReading { sensor: string; at: string; wbgt: number }

/** The last `n` readings of every sensor since `sinceIso`, oldest first. */
export function recentReadings(n: number, sinceIso: string): StoredReading[] {
  const rows = heatDb().prepare(`
    SELECT sensor_id, at, wbgt FROM (
      SELECT sensor_id, at, wbgt, ROW_NUMBER() OVER (PARTITION BY sensor_id ORDER BY at DESC) AS k FROM readings WHERE at >= ?
    ) WHERE k <= ? ORDER BY at`).all(sinceIso, n) as Row[];
  return rows.map((r) => ({ sensor: String(r.sensor_id), at: String(r.at), wbgt: Number(r.wbgt) }));
}

export interface HourlyMean { sensor: string; hour: string; wbgt: number; n: number }

/** Mean reading per sensor per UTC hour since `sinceIso`, for calibration. `hour` is the ISO hour, e.g. 2026-12-10T09. */
export function hourlyMeans(sinceIso: string): HourlyMean[] {
  const rows = heatDb().prepare(`
    SELECT sensor_id, substr(at, 1, 13) AS hour, AVG(wbgt) AS wbgt, COUNT(*) AS n
    FROM readings WHERE at >= ? GROUP BY sensor_id, hour ORDER BY hour`).all(sinceIso) as Row[];
  return rows.map((r) => ({ sensor: String(r.sensor_id), hour: String(r.hour), wbgt: Number(r.wbgt), n: Number(r.n) }));
}

/** Each sensor's newest reading since `sinceIso`; a sensor silent since then is left out. */
export function latestValues(sinceIso: string): Record<string, number> {
  return Object.fromEntries(recentReadings(1, sinceIso).map((r) => [r.sensor, r.wbgt]));
}

export interface SensorDay { sensor: string; max: number; mean: number; readings: number; overAlarm: number }

/** Each sensor's highest and mean reading in [fromIso, toIso), and how many readings were at or over `alarmFrom`. */
export function sensorDay(fromIso: string, toIso: string, alarmFrom: number): SensorDay[] {
  const rows = heatDb().prepare(`
    SELECT sensor_id, MAX(wbgt) AS max, AVG(wbgt) AS mean, COUNT(*) AS n, SUM(wbgt >= ?) AS over
    FROM readings WHERE at >= ? AND at < ? GROUP BY sensor_id ORDER BY sensor_id`).all(alarmFrom, fromIso, toIso) as Row[];
  return rows.map((r) => ({ sensor: String(r.sensor_id), max: Number(r.max), mean: Number(r.mean), readings: Number(r.n), overAlarm: Number(r.over) }));
}
