/* Camera module storage: one SQLite file (Node's built-in driver), created and seeded on first use.
   Server-only: imported by the route handlers under app/api. */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEMO, LATER_SAMPLES, SAMPLE_VERSION } from '../camera/demo';
import { CHECK_FPS, EVENT_MERGE_WINDOW_S } from '../camera/constants';
import { mergeRepeats, type Occurrence } from '../camera/merge';
import { buildEvents } from '../camera/rules';
import type { Box, Camera, DetectedEvent, EventType, Gear, GearCheck, ObjectTracks, PersonLink, Point, Processing, Review, ReviewRecord, SiteRisk, Tracks, Video, Zone, ZoneKind } from '../camera/types';
import type { PackVideo } from '../camera/packs';
import { PACK_RESULT_KEYS, packResults } from './pack-results';

export const DATA_DIR = process.env.CAMERA_DATA_DIR ?? path.join(process.cwd(), 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cameras (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, area TEXT NOT NULL DEFAULT '',
  required_gear TEXT NOT NULL DEFAULT '[]', confirm_frames INTEGER NOT NULL, sort INTEGER NOT NULL,
  stream_url TEXT NOT NULL DEFAULT '', site_risk TEXT NOT NULL DEFAULT 'normal',
  check_fps INTEGER NOT NULL DEFAULT ${CHECK_FPS.default}, live_on INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY, camera_id TEXT NOT NULL REFERENCES cameras(id), name TEXT NOT NULL, points TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'restricted'
);
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY, camera_id TEXT NOT NULL REFERENCES cameras(id), file_name TEXT NOT NULL,
  src TEXT NOT NULL DEFAULT '', poster TEXT, sprite TEXT, recorded_at TEXT NOT NULL,
  duration_s REAL NOT NULL DEFAULT 0, fps REAL NOT NULL DEFAULT 25, status TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0, error TEXT, tracks TEXT, credit TEXT, created_at TEXT NOT NULL, gear TEXT, objects TEXT,
  people TEXT
);
CREATE TABLE IF NOT EXISTS reviews (
  event_id TEXT PRIMARY KEY, review TEXT NOT NULL, updated_at TEXT NOT NULL, reason TEXT, reclass TEXT, merged_into TEXT
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, camera_id TEXT NOT NULL, video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  type TEXT NOT NULL, description TEXT NOT NULL, t REAL NOT NULL, frame INTEGER NOT NULL, confidence REAL NOT NULL,
  track_id INTEGER NOT NULL, zone_id TEXT, gear TEXT, box TEXT, repeats INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS events_by_video ON events(video_id);
CREATE TABLE IF NOT EXISTS rule_modes (type TEXT PRIMARY KEY, mode TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL UNIQUE, video_id TEXT NOT NULL, camera_id TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT '', type TEXT NOT NULL, severity TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', occurred_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  decision_undone_at TEXT
);
CREATE TABLE IF NOT EXISTS alert_messages (event_id TEXT NOT NULL, level INTEGER NOT NULL, role TEXT NOT NULL, channel TEXT NOT NULL, status TEXT NOT NULL, sent_at TEXT NOT NULL, error TEXT, UNIQUE (event_id, level));
CREATE TABLE IF NOT EXISTS follow_up_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  title TEXT NOT NULL, owner TEXT NOT NULL, due TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);`;

/* Storage modes:
   - local: a database file on this server's disk. Changes and uploads are kept.
   - read-only preview: the sample data in memory, nothing saved, no uploads. Used on Vercel, whose file
     system is read-only and not shared between requests, and as a fallback whenever the disk cannot be written.
   CAMERA_STORAGE=local or =readonly overrides the automatic choice. */
const WANT_READ_ONLY = process.env.CAMERA_STORAGE ? process.env.CAMERA_STORAGE === 'readonly' : process.env.VERCEL === '1';

// One connection per server process; dev hot reloads reuse it instead of opening a new one each time.
// Rename the key whenever the stored shape changes, or a running dev server would hand back the old object.
const holder = globalThis as unknown as { cameraStoreV14?: { conn: DatabaseSync; readOnly: boolean } };

function open(): { conn: DatabaseSync; readOnly: boolean } {
  if (holder.cameraStoreV14) return holder.cameraStoreV14;
  let conn: DatabaseSync;
  let readOnly = WANT_READ_ONLY;
  try {
    if (readOnly) throw new Error('read-only preview requested');
    mkdirSync(UPLOAD_DIR, { recursive: true });
    conn = new DatabaseSync(path.join(DATA_DIR, 'camera.db'));
    conn.exec('PRAGMA foreign_keys = ON;' + SCHEMA);
  } catch (err) {
    if (!readOnly) console.error(`[camera] cannot use ${DATA_DIR}; running as a read-only preview:`, err);
    readOnly = true;
    conn = new DatabaseSync(':memory:');
    conn.exec('PRAGMA foreign_keys = ON;' + SCHEMA);
  }
  const { n } = conn.prepare('SELECT COUNT(*) AS n FROM cameras').get() as { n: number };
  if (n === 0) seed(conn);
  else upgrade(conn);
  addPackColumns(conn);
  addLaterSamples(conn);
  // Events are derived data: rebuilding them on start keeps them in step after any rules-code change.
  refreshEvents(conn, {});
  holder.cameraStoreV14 = { conn, readOnly };
  return holder.cameraStoreV14;
}

/** Brings a database made by an older version up to date. */
function upgrade(conn: DatabaseSync): void {
  const has = (table: string, col: string) => (conn.prepare(`PRAGMA table_info(${table})`).all() as Row[]).some((c) => c.name === col);
  inTransaction(conn, () => {
    // Gear checks: fill in the sample videos' hand-checked results.
    if (!has('videos', 'gear')) {
      conn.exec('ALTER TABLE videos ADD COLUMN gear TEXT');
      for (const v of DEMO.videos) conn.prepare('UPDATE videos SET gear = ? WHERE id = ?').run(JSON.stringify(v.gear), v.id);
    }
    if (!has('cameras', 'stream_url')) conn.exec("ALTER TABLE cameras ADD COLUMN stream_url TEXT NOT NULL DEFAULT ''");
    if (!has('cameras', 'check_fps')) conn.exec(`ALTER TABLE cameras ADD COLUMN check_fps INTEGER NOT NULL DEFAULT ${CHECK_FPS.default}`);
    if (!has('cameras', 'live_on')) conn.exec('ALTER TABLE cameras ADD COLUMN live_on INTEGER NOT NULL DEFAULT 1');
    if (!has('videos', 'objects')) conn.exec('ALTER TABLE videos ADD COLUMN objects TEXT');
    if (!has('videos', 'people')) conn.exec('ALTER TABLE videos ADD COLUMN people TEXT');
    if (!has('events', 'box')) conn.exec('ALTER TABLE events ADD COLUMN box TEXT');
    if (!has('events', 'repeats')) conn.exec('ALTER TABLE events ADD COLUMN repeats INTEGER NOT NULL DEFAULT 1');
    // FR-B2, C3: areas drawn before kinds existed were all restricted areas; cameras start at normal site risk.
    if (!has('zones', 'kind')) conn.exec("ALTER TABLE zones ADD COLUMN kind TEXT NOT NULL DEFAULT 'restricted'");
    if (!has('cameras', 'site_risk')) conn.exec("ALTER TABLE cameras ADD COLUMN site_risk TEXT NOT NULL DEFAULT 'normal'");
    for (const col of ['reason', 'reclass', 'merged_into']) if (!has('reviews', col)) conn.exec(`ALTER TABLE reviews ADD COLUMN ${col} TEXT`);
  });
}

/** Each pack result field is a JSON column on videos (see pack-results.ts); added when its pack is first used. */
function addPackColumns(conn: DatabaseSync): void {
  const cols = new Set((conn.prepare('PRAGMA table_info(videos)').all() as Row[]).map((c) => String(c.name)));
  for (const key of PACK_RESULT_KEYS) if (!cols.has(key)) conn.exec(`ALTER TABLE videos ADD COLUMN ${key} TEXT`);
}

const db = (): DatabaseSync => open().conn;
/** The shared connection, for the server modules that own their own tables (incidents.ts, rule-modes-db.ts). */
export const cameraDb = db;

/** True when nothing can be saved (see storage modes above). */
export const isReadOnly = (): boolean => open().readOnly;

function seed(conn: DatabaseSync): void {
  inTransaction(conn, () => {
    DEMO.cameras.forEach((c) => insertSample(conn, c.id));
    conn.exec(`PRAGMA user_version = ${SAMPLE_VERSION}`);
  });
}

/** One sample camera with its areas and videos, placed after the cameras already there. */
function insertSample(conn: DatabaseSync, cameraId: string): void {
  const camera = DEMO.cameras.find((c) => c.id === cameraId);
  if (!camera) return;
  const { sort } = conn.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS sort FROM cameras').get() as { sort: number };
  const now = new Date().toISOString();
  insertCamera(conn, camera, sort);
  DEMO.zones.filter((z) => z.cameraId === cameraId).forEach((z) => insertZone(conn, z));
  for (const v of DEMO.videos.filter((x) => x.cameraId === cameraId)) {
    conn.prepare(
      `INSERT INTO videos (id, camera_id, file_name, src, poster, sprite, recorded_at, duration_s, fps, status, progress, tracks, objects, gear, credit, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(v.id, v.cameraId, v.fileName, v.src, v.poster ?? null, v.sprite ?? null, v.recordedAt, v.durationS, v.fps, v.status, 0,
      JSON.stringify(v.tracks), v.objects ? JSON.stringify(v.objects) : null, JSON.stringify(v.gear), v.credit ?? null, now);
  }
}

/** Sample cameras added since this database was seeded, each once: user_version records the samples it has had, so a
    sample someone deleted is not brought back. A camera of the same id made by hand is left alone. */
function addLaterSamples(conn: DatabaseSync): void {
  const { user_version: had } = conn.prepare('PRAGMA user_version').get() as { user_version: number };
  if (had >= SAMPLE_VERSION) return;
  inTransaction(conn, () => {
    for (const s of LATER_SAMPLES.filter((x) => x.version > had)) {
      if (!conn.prepare('SELECT 1 FROM cameras WHERE id = ?').get(s.cameraId)) insertSample(conn, s.cameraId);
    }
    conn.exec(`PRAGMA user_version = ${SAMPLE_VERSION}`);
  });
}

/* ---------- row mapping ---------- */
export type Row = Record<string, string | number | null>;
export const str = (v: Row[string]) => (v === null ? undefined : String(v));

const toCamera = (r: Row): Camera => ({
  id: String(r.id), name: String(r.name), area: String(r.area),
  requiredGear: JSON.parse(String(r.required_gear)) as Gear[], confirmFrames: Number(r.confirm_frames), streamUrl: String(r.stream_url ?? ''),
  siteRisk: String(r.site_risk ?? 'normal') as SiteRisk,
  checkFps: Number(r.check_fps ?? CHECK_FPS.default),
  liveOn: Number(r.live_on ?? 1) === 1,
});
const toZone = (r: Row): Zone => ({
  id: String(r.id), cameraId: String(r.camera_id), name: String(r.name), kind: String(r.kind ?? 'restricted') as ZoneKind,
  points: JSON.parse(String(r.points)) as Point[],
});
const toVideo = (r: Row): Video => ({
  id: String(r.id), cameraId: String(r.camera_id), fileName: String(r.file_name), src: String(r.src),
  poster: str(r.poster), sprite: str(r.sprite), recordedAt: String(r.recorded_at), startedAt: new Date(startedAt(r)).toISOString(),
  durationS: Number(r.duration_s), fps: Number(r.fps), status: String(r.status) as Processing, progress: Number(r.progress),
  error: str(r.error), tracks: r.tracks ? (JSON.parse(String(r.tracks)) as Tracks) : undefined,
  objects: r.objects ? (JSON.parse(String(r.objects)) as ObjectTracks) : undefined,
  gear: r.gear ? (JSON.parse(String(r.gear)) as GearCheck) : undefined,
  people: r.people ? (JSON.parse(String(r.people)) as PersonLink[]) : undefined,
  credit: str(r.credit),
  ...packResults(Object.fromEntries(PACK_RESULT_KEYS.map((k) => [k, r[k] ? JSON.parse(String(r[k])) : undefined]))),
});
const toEvent = (r: Row): DetectedEvent => ({
  id: String(r.id), cameraId: String(r.camera_id), videoId: String(r.video_id), type: String(r.type) as EventType,
  description: String(r.description), t: Number(r.t), frame: Number(r.frame), confidence: Number(r.confidence),
  trackId: Number(r.track_id), zoneId: str(r.zone_id), gear: str(r.gear) as Gear | undefined,
  box: r.box ? (JSON.parse(String(r.box)) as Box) : undefined, repeats: Number(r.repeats ?? 1),
});

/* ---------- events ---------- */
/** When a video's footage started, in epoch ms. A live clip is stored right after it ends, so it started
    duration earlier; an upload's recording time is unknown, and merge.ts never joins two uploads anyway. */
const startedAt = (r: Row): number => Date.parse(String(r.created_at)) - (String(r.id).startsWith('live-') ? Number(r.duration_s) * 1000 : 0);

/** Re-runs the rules for every completed video of the cameras in scope and replaces their stored events, merging
    repeats (FR-C2). A whole camera is rebuilt even for one video, because repeats join across its live clips.
    Review decisions live in their own table under the same deterministic event ids, so they survive a re-run.
    Must not be called inside another transaction. */
function refreshEvents(conn: DatabaseSync, scope: { cameraId?: string; videoId?: string }): void {
  const cameras = (conn.prepare('SELECT * FROM cameras').all() as Row[]).map(toCamera);
  const zones = (conn.prepare('SELECT * FROM zones').all() as Row[]).map(toZone);
  const videoCamera = scope.videoId ? (conn.prepare('SELECT camera_id FROM videos WHERE id = ?').get(scope.videoId) as Row | undefined)?.camera_id : undefined;
  const only = scope.cameraId ?? (videoCamera === undefined ? undefined : String(videoCamera));
  if (scope.videoId && only === undefined) return;
  const insert = conn.prepare(
    'INSERT INTO events (id, camera_id, video_id, type, description, t, frame, confidence, track_id, zone_id, gear, box, repeats) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  inTransaction(conn, () => {
    for (const camera of cameras.filter((c) => only === undefined || c.id === only)) {
      const rows = conn.prepare("SELECT * FROM videos WHERE status = 'completed' AND camera_id = ?").all(camera.id) as Row[];
      const occurrences: Occurrence[] = rows.flatMap((r) => {
        const video = toVideo(r);
        const start = startedAt(r);
        return buildEvents(video, camera, zones).map((event) => ({ event, at: start + event.t * 1000, live: video.id.startsWith('live-') }));
      });
      conn.prepare('DELETE FROM events WHERE camera_id = ?').run(camera.id);
      for (const e of mergeRepeats(occurrences, EVENT_MERGE_WINDOW_S)) {
        insert.run(e.id, e.cameraId, e.videoId, e.type, e.description, e.t, e.frame, e.confidence, e.trackId, e.zoneId ?? null, e.gear ?? null,
          e.box ? JSON.stringify(e.box) : null, e.repeats);
      }
    }
  });
}

/* ---------- reads ---------- */
/** How many events a video has; live clips without any are not kept. */
export function countEvents(videoId: string): number {
  return (db().prepare('SELECT COUNT(*) AS n FROM events WHERE video_id = ?').get(videoId) as { n: number }).n;
}

export function listEvents(): DetectedEvent[] {
  return (db().prepare('SELECT * FROM events ORDER BY video_id, t').all() as Row[]).map(toEvent);
}

const toReview = (r: Row): ReviewRecord => ({
  review: String(r.review) as Review, reason: str(r.reason), reclass: str(r.reclass) as EventType | undefined,
  mergedInto: str(r.merged_into), decidedAt: str(r.updated_at),
});

/** One event as stored, or undefined. */
export function getEvent(id: string): DetectedEvent | undefined {
  const r = db().prepare('SELECT * FROM events WHERE id = ?').get(id) as Row | undefined;
  return r ? toEvent(r) : undefined;
}

/** Every decision, keyed by event id. */
export function listReviews(): Record<string, ReviewRecord> {
  const reviews: Record<string, ReviewRecord> = {};
  for (const r of db().prepare('SELECT * FROM reviews').all() as Row[]) reviews[String(r.event_id)] = toReview(r);
  return reviews;
}

export function listAll(): { cameras: Camera[]; zones: Zone[]; videos: Video[]; events: DetectedEvent[]; reviews: Record<string, ReviewRecord>; readOnly: boolean } {
  const conn = db();
  const reviews = listReviews();
  return {
    cameras: (conn.prepare('SELECT * FROM cameras ORDER BY sort').all() as Row[]).map(toCamera),
    zones: (conn.prepare('SELECT * FROM zones ORDER BY rowid').all() as Row[]).map(toZone),
    videos: (conn.prepare('SELECT * FROM videos ORDER BY created_at, rowid').all() as Row[]).map(toVideo),
    events: listEvents(),
    reviews,
    readOnly: isReadOnly(),
  };
}

export function getCamera(id: string): Camera | undefined {
  const r = db().prepare('SELECT * FROM cameras WHERE id = ?').get(id) as Row | undefined;
  return r ? toCamera(r) : undefined;
}

export function getVideo(id: string): Video | undefined {
  const r = db().prepare('SELECT * FROM videos WHERE id = ?').get(id) as Row | undefined;
  return r ? toVideo(r) : undefined;
}

/* ---------- writes ---------- */
export function createCamera(): Camera {
  const conn = db();
  const ids = new Set((conn.prepare('SELECT id FROM cameras').all() as Row[]).map((r) => String(r.id)));
  let n = 20;
  while (ids.has(`CAM ${n}`)) n++;
  const { sort } = conn.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS sort FROM cameras').get() as { sort: number };
  const cam: Camera = { id: `CAM ${n}`, name: `New camera ${ids.size + 1}`, area: '', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true };
  insertCamera(conn, cam, sort);
  return cam;
}

function insertCamera(conn: DatabaseSync, c: Camera, sort: number): void {
  conn.prepare('INSERT INTO cameras (id, name, area, required_gear, confirm_frames, sort, stream_url, site_risk, check_fps, live_on) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(c.id, c.name, c.area, JSON.stringify(c.requiredGear), c.confirmFrames, sort, c.streamUrl, c.siteRisk, c.checkFps, c.liveOn ? 1 : 0);
}

function insertZone(conn: DatabaseSync, z: Zone): void {
  conn.prepare('INSERT INTO zones (id, camera_id, name, points, kind) VALUES (?,?,?,?,?)').run(z.id, z.cameraId, z.name, JSON.stringify(z.points), z.kind);
}

export function updateCamera(c: Camera): Camera | undefined {
  const res = db().prepare('UPDATE cameras SET name = ?, area = ?, required_gear = ?, confirm_frames = ?, stream_url = ?, site_risk = ?, check_fps = ?, live_on = ? WHERE id = ?')
    .run(c.name, c.area, JSON.stringify(c.requiredGear), c.confirmFrames, c.streamUrl, c.siteRisk, c.checkFps, c.liveOn ? 1 : 0, c.id);
  if (!res.changes) return undefined;
  refreshEvents(db(), { cameraId: c.id });
  return c;
}

export function createZone(z: Zone): Zone {
  insertZone(db(), z);
  refreshEvents(db(), { cameraId: z.cameraId });
  return z;
}

export function renameZone(id: string, name: string): Zone | undefined {
  db().prepare('UPDATE zones SET name = ? WHERE id = ?').run(name, id);
  const r = db().prepare('SELECT * FROM zones WHERE id = ?').get(id) as Row | undefined;
  if (!r) return undefined;
  const zone = toZone(r);
  // Event descriptions name the area, so they are rebuilt with the new name.
  refreshEvents(db(), { cameraId: zone.cameraId });
  return zone;
}

/** Deletes an area and the review decisions on its entries (event ids look like video:zone:<zoneId>:…). */
export function deleteZone(id: string): boolean {
  const conn = db();
  const zone = conn.prepare('SELECT camera_id FROM zones WHERE id = ?').get(id) as Row | undefined;
  if (!zone) return false;
  inTransaction(conn, () => {
    conn.prepare("DELETE FROM reviews WHERE event_id LIKE '%:zone:' || ? || ':%'").run(id);
    conn.prepare('DELETE FROM zones WHERE id = ?').run(id);
  });
  refreshEvents(conn, { cameraId: String(zone.camera_id) });
  return true;
}

/** What still belongs to a camera; it can only be deleted once both are zero. */
export function cameraUsage(id: string): { videos: number; zones: number } {
  const conn = db();
  const count = (table: string) => (conn.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE camera_id = ?`).get(id) as { n: number }).n;
  return { videos: count('videos'), zones: count('zones') };
}

export function countCameras(): number {
  return (db().prepare('SELECT COUNT(*) AS n FROM cameras').get() as { n: number }).n;
}

export function deleteCamera(id: string): boolean {
  return db().prepare('DELETE FROM cameras WHERE id = ?').run(id).changes > 0;
}

/** Deletes a video row, its events (by cascade) and the review decisions on them (event ids start with the video id). */
export function deleteVideo(id: string): boolean {
  const conn = db();
  const row = conn.prepare('SELECT camera_id FROM videos WHERE id = ?').get(id) as Row | undefined;
  const deleted = inTransaction(conn, () => {
    conn.prepare("DELETE FROM reviews WHERE event_id LIKE ? || ':%'").run(id);
    return conn.prepare('DELETE FROM videos WHERE id = ?').run(id).changes > 0;
  });
  // Its events may have absorbed repeats from later clips; those become events of their own again.
  if (deleted && row) refreshEvents(conn, { cameraId: String(row.camera_id) });
  return deleted;
}

function inTransaction<T>(conn: DatabaseSync, work: () => T): T {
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

/** `createdAt`: when the footage ended, for a live clip that may arrive late (FR-B5); defaults to now.
    Live clips' real times come from it (see startedAt), so repeats still merge correctly after an outage. */
export function insertVideo(v: Video, createdAt: string = new Date().toISOString()): Video {
  db().prepare(
    `INSERT INTO videos (id, camera_id, file_name, src, recorded_at, duration_s, fps, status, progress, error, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(v.id, v.cameraId, v.fileName, v.src, v.recordedAt, v.durationS, v.fps, v.status, v.progress ?? 0, v.error ?? null, createdAt);
  return v;
}

type CoreField = 'src' | 'poster' | 'sprite' | 'durationS' | 'fps' | 'status' | 'progress' | 'error' | 'tracks' | 'objects' | 'gear' | 'people';
/** Fields the analysis can change on a video, the packs' result fields included (packResults). */
export type VideoPatch = Partial<Pick<Video, CoreField> & PackVideo>;
const COLUMN: Record<CoreField, string> = {
  src: 'src', poster: 'poster', sprite: 'sprite', durationS: 'duration_s', fps: 'fps', status: 'status', progress: 'progress', error: 'error', tracks: 'tracks', gear: 'gear',
  objects: 'objects', people: 'people',
};
const JSON_COLUMNS = new Set<string>(['tracks', 'objects', 'gear', 'people', ...PACK_RESULT_KEYS]);
/** Column of a patch field; pack fields use their own name, and fields of a pack not in use are ignored. */
const columnOf = (k: string): string | undefined => (k in COLUMN ? COLUMN[k as CoreField] : PACK_RESULT_KEYS.includes(k) ? k : undefined);

export function updateVideo(id: string, patch: VideoPatch): Video | undefined {
  const fields = patch as Record<string, unknown>;
  const keys = Object.keys(fields).filter((k) => columnOf(k));
  if (keys.length) {
    const values = keys.map((k) => (JSON_COLUMNS.has(k) ? JSON.stringify(fields[k]) : (fields[k] ?? null))) as (string | number | null)[];
    db().prepare(`UPDATE videos SET ${keys.map((k) => `${columnOf(k)} = ?`).join(', ')} WHERE id = ?`).run(...values, id);
  }
  // Analysis just finished: create its events now, whether or not anyone has the page open.
  if (patch.status === 'completed') refreshEvents(db(), { videoId: id });
  return getVideo(id);
}

/** Saves a decision; one with nothing decided (needs review, not reclassified) removes the row. Returns what was saved. */
export function setReview(eventId: string, rec: ReviewRecord): ReviewRecord {
  if (rec.review === 'needs_review' && !rec.reclass) {
    db().prepare('DELETE FROM reviews WHERE event_id = ?').run(eventId);
    return { review: 'needs_review' };
  }
  const decidedAt = new Date().toISOString();
  db().prepare(
    `INSERT INTO reviews (event_id, review, updated_at, reason, reclass, merged_into) VALUES (?,?,?,?,?,?)
     ON CONFLICT(event_id) DO UPDATE SET review = excluded.review, updated_at = excluded.updated_at, reason = excluded.reason,
       reclass = excluded.reclass, merged_into = excluded.merged_into`,
  ).run(eventId, rec.review, decidedAt, rec.reason ?? null, rec.reclass ?? null, rec.mergedInto ?? null);
  return { ...rec, decidedAt };
}

/** The camera of a stored event, for checking that a merge stays on one camera. */
export function eventCamera(eventId: string): string | undefined {
  const r = db().prepare('SELECT camera_id FROM events WHERE id = ?').get(eventId) as Row | undefined;
  return r ? String(r.camera_id) : undefined;
}
