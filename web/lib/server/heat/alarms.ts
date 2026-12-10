/* Heat alarms on the server: opened and cleared from live readings, escalated up the ladder while nobody has
   acknowledged them, with every message sent kept as a trail. Server-only. */
import { ALARM_FROM, CLEAR_BELOW, dueLevel, ESCALATION, type Alarm, type AlarmList } from '../../heat/alarms';
import { wbgtSensors } from '../../heat/data';
import { fmtWbgt, workRest } from '../../heat/wbgt';
import { heatDb, inTransaction, type Row } from './db';
import { alertChannel, send } from './notify';

const DAY_MS = 86_400_000;
const opt = (v: Row[string]): string | undefined => (v === null ? undefined : String(v));

interface Pending { alarmId: number; level: number; text: string; detail: Record<string, unknown> }

function message(a: { sensor: string; area: string; value: number; level: number }): string {
  const who = ESCALATION[a.level]?.role ?? 'Site';
  const prefix = a.level ? `Not acknowledged, escalated to ${who}` : `To ${who}`;
  return `${prefix}: heat alarm at ${a.area} (${a.sensor}), ${fmtWbgt(a.value)} °C WBGT. ${workRest(a.value).label}.`;
}

/**
 * Checks the latest reading of every sensor: opens an alarm at ALARM_FROM, keeps its peak, clears it under
 * CLEAR_BELOW, and escalates any open, unacknowledged alarm whose next level is due. The database work is one
 * synchronous transaction, so two streams ticking at once cannot send the same message twice.
 */
export async function evaluateAlarms(values: Record<string, number>, ms: number): Promise<void> {
  const now = new Date(ms).toISOString();
  const db = heatDb();
  const pending: Pending[] = inTransaction(() => {
    const out: Pending[] = [];
    for (const sensor of wbgtSensors) {
      const value = values[sensor.id];
      if (value === undefined) continue;
      const open = db.prepare('SELECT id, peak, opened_at, level, acked_at FROM alarms WHERE sensor_id = ? AND cleared_at IS NULL').get(sensor.id) as Row | undefined;
      if (!open) {
        if (value < ALARM_FROM) continue;
        const id = Number(db.prepare('INSERT INTO alarms (sensor_id, area, band, peak, opened_at) VALUES (?, ?, ?, ?, ?)').run(sensor.id, sensor.area, workRest(value).short, value, now).lastInsertRowid);
        out.push({ alarmId: id, level: 0, text: message({ sensor: sensor.id, area: sensor.area, value, level: 0 }), detail: { alarm: id, sensor: sensor.id, area: sensor.area, wbgt: value, level: 0 } });
        continue;
      }
      const id = Number(open.id);
      if (value < CLEAR_BELOW) {
        db.prepare('UPDATE alarms SET cleared_at = ? WHERE id = ?').run(now, id);
        continue;
      }
      if (value > Number(open.peak)) db.prepare('UPDATE alarms SET peak = ?, band = ? WHERE id = ?').run(value, workRest(value).short, id);
      if (open.acked_at !== null) continue;
      const due = dueLevel(ms - Date.parse(String(open.opened_at)));
      for (let level = Number(open.level) + 1; level <= due; level++) {
        out.push({ alarmId: id, level, text: message({ sensor: sensor.id, area: sensor.area, value, level }), detail: { alarm: id, sensor: sensor.id, area: sensor.area, wbgt: value, level } });
      }
      if (due > Number(open.level)) db.prepare('UPDATE alarms SET level = ? WHERE id = ?').run(due, id);
    }
    return out;
  });

  // Messages go out after the transaction: a slow webhook must not hold the database.
  for (const p of pending) {
    const outcome = await send(p.text, p.detail);
    db.prepare('INSERT INTO notifications (alarm_id, level, channel, recipient, message, sent_at, status, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(p.alarmId, p.level, outcome.channel, ESCALATION[p.level]?.role ?? '', p.text, new Date().toISOString(), outcome.status, outcome.error ?? null);
  }
}

function toAlarms(rows: Row[]): Alarm[] {
  const notes = heatDb().prepare('SELECT * FROM notifications WHERE alarm_id = ? ORDER BY id');
  return rows.map((r): Alarm => ({
    id: Number(r.id),
    sensor: String(r.sensor_id),
    area: String(r.area),
    peak: Number(r.peak),
    openedAt: String(r.opened_at),
    level: Number(r.level),
    ackedAt: opt(r.acked_at),
    ackedBy: opt(r.acked_by),
    clearedAt: opt(r.cleared_at),
    notifications: (notes.all(r.id) as Row[]).map((n) => ({
      level: Number(n.level),
      role: String(n.recipient),
      channel: String(n.channel) === 'webhook' ? 'webhook' : 'log',
      status: String(n.status) === 'sent' ? 'sent' : String(n.status) === 'failed' ? 'failed' : 'logged',
      sentAt: String(n.sent_at),
      error: opt(n.error),
    })),
  }));
}

/** Open alarms, and every alarm opened in the last day, newest first, each with its message trail. */
export function listAlarms(ms: number = Date.now()): AlarmList {
  const since = new Date(ms - DAY_MS).toISOString();
  const rows = heatDb().prepare('SELECT * FROM alarms WHERE cleared_at IS NULL OR opened_at >= ? ORDER BY opened_at DESC').all(since) as Row[];
  return { alarms: toAlarms(rows), channel: alertChannel() };
}

/** Alarms opened in [fromIso, toIso), oldest first: a day's record for the report. */
export function alarmsOpenedBetween(fromIso: string, toIso: string): Alarm[] {
  return toAlarms(heatDb().prepare('SELECT * FROM alarms WHERE opened_at >= ? AND opened_at < ? ORDER BY opened_at').all(fromIso, toIso) as Row[]);
}

export type AckResult = 'acked' | 'missing' | 'already';

/** Acknowledging stops the escalation; the alarm itself stays open until the reading falls. */
export function ackAlarm(id: number, by: string, ms: number = Date.now()): AckResult {
  const row = heatDb().prepare('SELECT acked_at FROM alarms WHERE id = ?').get(id) as Row | undefined;
  if (!row) return 'missing';
  if (row.acked_at !== null) return 'already';
  heatDb().prepare('UPDATE alarms SET acked_at = ?, acked_by = ? WHERE id = ?').run(new Date(ms).toISOString(), by, id);
  return 'acked';
}
