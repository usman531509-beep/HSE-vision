/* The live sensor feed the page streams, from whichever source is on: the simulator (recorded once a minute so
   alarms, calibration and the daily report have history) or readings a real gateway has posted. Server-only. */
import { fmtClock } from '../../heat/dates';
import { wbgtSensors } from '../../heat/data';
import { HISTORY_LEN, type History, type Snapshot } from '../../heat/feed';
import { OFFLINE_AFTER_MS } from '../../heat/readings';
import { siteClock } from '../../heat/site';
import { latestValues, recentReadings, recordReadings } from './readings';

const MINUTE_MS = 60_000;
const clockOf = (iso: string): string => fmtClock(siteClock(Date.parse(iso)).hour, true);
const since = (ms: number): string => new Date(ms - OFFLINE_AFTER_MS).toISOString();

/** Keeps one simulated reading per sensor per minute; every open stream calls this, and repeats are ignored. */
export function recordSimulated(snap: Snapshot, ms: number): void {
  const at = new Date(Math.floor(ms / MINUTE_MS) * MINUTE_MS).toISOString();
  recordReadings(Object.entries(snap.values).map(([sensor, wbgt]) => ({ sensor, at, wbgt })), 'simulated');
}

/** The gateway's recent readings, shaped like the simulator's backfill. */
export function storedHistory(ms: number): History {
  const rows = recentReadings(HISTORY_LEN, since(ms));
  const values = Object.fromEntries(wbgtSensors.map((s) => [s.id, rows.filter((r) => r.sensor === s.id).map((r) => r.wbgt)]));
  const times = [...new Set(rows.map((r) => r.at))].slice(-HISTORY_LEN);
  return { at: times.map(clockOf), values };
}

/** Each sensor's newest gateway reading, stamped with the newest time among them. */
export function storedSnapshot(ms: number): Snapshot {
  const rows = recentReadings(1, since(ms));
  const newest = rows.reduce((m, r) => (r.at > m ? r.at : m), '');
  return { at: newest ? clockOf(newest) : '', values: latestValues(since(ms)) };
}
