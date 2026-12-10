/* Heat module storage: one SQLite file (Node's built-in driver), separate from the camera database so the two
   modules never share tables. Holds what must outlive a page reload: briefing decisions, sensor readings and
   heat alarms with their escalation trail. Server-only. */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = process.env.HEAT_DATA_DIR ?? path.join(process.cwd(), 'data');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY, decision TEXT NOT NULL, decided_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS readings (
  sensor_id TEXT NOT NULL, at TEXT NOT NULL, wbgt REAL NOT NULL, source TEXT NOT NULL,
  PRIMARY KEY (sensor_id, at)
);
CREATE INDEX IF NOT EXISTS readings_by_time ON readings(at);
CREATE TABLE IF NOT EXISTS alarms (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sensor_id TEXT NOT NULL, area TEXT NOT NULL, band TEXT NOT NULL,
  peak REAL NOT NULL, opened_at TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 0,
  acked_at TEXT, acked_by TEXT, cleared_at TEXT
);
CREATE INDEX IF NOT EXISTS alarms_open ON alarms(cleared_at);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, alarm_id INTEGER NOT NULL REFERENCES alarms(id), level INTEGER NOT NULL,
  channel TEXT NOT NULL, recipient TEXT NOT NULL, message TEXT NOT NULL, sent_at TEXT NOT NULL,
  status TEXT NOT NULL, error TEXT
);`;

/* Storage modes, as in the camera module: a file on this server's disk, or an in-memory preview where the disk is
   read-only (Vercel) or cannot be written. HEAT_STORAGE=local or =readonly overrides the automatic choice. */
const WANT_MEMORY = process.env.HEAT_STORAGE ? process.env.HEAT_STORAGE === 'readonly' : process.env.VERCEL === '1';

// One connection per server process; dev hot reloads reuse it. Rename the key when the schema changes.
const holder = globalThis as unknown as { heatStoreV1?: { conn: DatabaseSync; persistent: boolean } };

function open(): { conn: DatabaseSync; persistent: boolean } {
  if (holder.heatStoreV1) return holder.heatStoreV1;
  let conn: DatabaseSync;
  let persistent = !WANT_MEMORY;
  try {
    if (!persistent) throw new Error('in-memory preview requested');
    mkdirSync(DATA_DIR, { recursive: true });
    conn = new DatabaseSync(path.join(DATA_DIR, 'heat.db'));
  } catch (err) {
    if (persistent) console.error(`[heat] cannot use ${DATA_DIR}; keeping heat data in memory only:`, err);
    persistent = false;
    conn = new DatabaseSync(':memory:');
  }
  conn.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;' + SCHEMA);
  holder.heatStoreV1 = { conn, persistent };
  return holder.heatStoreV1;
}

export const heatDb = (): DatabaseSync => open().conn;
/** False when decisions and alarms only last until the server restarts. */
export const isPersistent = (): boolean => open().persistent;

export type Row = Record<string, string | number | bigint | null | Uint8Array>;

/** Runs `work` in one transaction, so a failure part-way leaves nothing half-written. */
export function inTransaction<T>(work: () => T): T {
  const conn = heatDb();
  conn.exec('BEGIN');
  try {
    const out = work();
    conn.exec('COMMIT');
    return out;
  } catch (err) {
    conn.exec('ROLLBACK');
    throw err;
  }
}
