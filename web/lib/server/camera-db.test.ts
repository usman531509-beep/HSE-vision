import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import type { ObjectBox } from '../camera/types';

// A database made before area kinds and site risk existed (FR-B2, C3): only the tables those columns were added to.
const dir = mkdtempSync(path.join(tmpdir(), 'camera-db-'));
const old = new DatabaseSync(path.join(dir, 'camera.db'));
old.exec(`
CREATE TABLE cameras (id TEXT PRIMARY KEY, name TEXT NOT NULL, area TEXT NOT NULL DEFAULT '', required_gear TEXT NOT NULL DEFAULT '[]',
  confirm_frames INTEGER NOT NULL, sort INTEGER NOT NULL, stream_url TEXT NOT NULL DEFAULT '');
CREATE TABLE zones (id TEXT PRIMARY KEY, camera_id TEXT NOT NULL REFERENCES cameras(id), name TEXT NOT NULL, points TEXT NOT NULL);
INSERT INTO cameras VALUES ('CAM 1', 'Forecourt', '', '[]', 12, 0, '');
INSERT INTO zones VALUES ('z-old', 'CAM 1', 'Old area', '[{"x":0,"y":0},{"x":9,"y":0},{"x":9,"y":9}]');`);
old.close();

afterAll(async () => {
  // Windows will not delete a database file that is still open.
  (await import('./camera-db')).cameraDb().close();
  rmSync(dir, { recursive: true, force: true });
});

describe('camera database upgrade', () => {
  it('turns existing areas into restricted areas and gives cameras normal site risk', async () => {
    // camera-db reads these when it is first imported, so they are set before the import.
    process.env.CAMERA_DATA_DIR = dir;
    process.env.CAMERA_STORAGE = 'local';
    const db = await import('./camera-db');
    const { cameras, zones, readOnly } = db.listAll();
    expect(readOnly).toBe(false);
    expect(zones.filter((z) => z.cameraId === 'CAM 1')).toEqual([expect.objectContaining({ id: 'z-old', kind: 'restricted' })]);
    expect(cameras[0].siteRisk).toBe('normal');
    expect(cameras[0].checkFps).toBe(3);
    expect(cameras[0].liveOn).toBe(true);   // cameras from before the switch existed stay on
    // New values are stored and read back.
    db.updateCamera({ ...cameras[0], siteRisk: 'high', liveOn: false });
    expect(db.getCamera('CAM 1')?.liveOn).toBe(false);
    db.createZone({ id: 'z-new', cameraId: 'CAM 1', name: 'Store', kind: 'restricted', points: zones[0].points });
    expect(db.getCamera('CAM 1')?.siteRisk).toBe('high');
    expect(db.listAll().zones.filter((z) => z.cameraId === 'CAM 1').map((z) => z.id)).toEqual(['z-old', 'z-new']);
  });

  it('gives an older database the vehicle ramp sample once, with its real vehicle events', async () => {
    const db = await import('./camera-db');
    const { cameras, zones } = db.listAll();
    expect(cameras.map((c) => c.id)).toEqual(['CAM 1', 'CAM 21']);
    expect(zones.find((z) => z.id === 'z-ramp-lane')).toMatchObject({ cameraId: 'CAM 21', kind: 'walkway' });
    // Two cars drive into the lane (car-2 at 1.6 s, car-4 at 2.08 s); repeats of one rule are one event (FR-C2).
    expect(db.listEvents().filter((e) => e.videoId === 'v-ramp')).toEqual([expect.objectContaining({
      id: 'v-ramp:zone:z-ramp-lane:vehicle-2:0', type: 'vehicle_in_walkway', t: 1.6, repeats: 2, trackId: 0,
    })]);
    // Deleted on purpose, it stays deleted: the database remembers it has had this sample.
    expect(db.deleteVideo('v-ramp')).toBe(true);
    expect(db.deleteZone('z-ramp-lane')).toBe(true);
    expect(db.deleteCamera('CAM 21')).toBe(true);
    const { user_version } = db.cameraDb().prepare('PRAGMA user_version').get() as { user_version: number };
    expect(user_version).toBe(2);
  });

  it('stores vehicle events for a walkway, and deleting the walkway drops them and their reviews', async () => {
    const db = await import('./camera-db');
    const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    db.createZone({ id: 'z-walk', cameraId: 'CAM 1', name: 'Walkway', kind: 'walkway', points: square });
    db.insertVideo({ id: 'v-car', cameraId: 'CAM 1', fileName: 'car.mp4', src: '', recordedAt: 'now', durationS: 2, fps: 25, status: 'processing' });
    const car: ObjectBox = [2, 20, 50, 60, 40, 0.9, 'car'];
    const times = [0, 0.33, 0.67];
    db.updateVideo('v-car', {
      status: 'completed', tracks: { fps: 3, w: 1280, h: 720, frames: times.map((t) => [t, []]) },
      objects: { fps: 3, w: 1280, h: 720, classes: ['car', 'motorcycle', 'bottle'], frames: times.map((t) => [t, [car]]) },
    });
    const id = 'v-car:zone:z-walk:vehicle-2:0';
    expect(db.getEvent(id)).toMatchObject({ type: 'vehicle_in_walkway', box: [20, 50, 60, 40], trackId: 0 });
    db.setReview(id, { review: 'confirmed' });
    expect(db.deleteZone('z-walk')).toBe(true);
    expect(db.getEvent(id)).toBeUndefined();
    expect(db.listReviews()[id]).toBeUndefined();
  });

  it('stores a rule mode only when it differs from the rule\'s default', async () => {
    const modes = await import('./rule-modes-db');
    const { cameraDb } = await import('./camera-db');
    const rows = () => cameraDb().prepare('SELECT type, mode FROM rule_modes ORDER BY type').all();
    expect(modes.isShadowRule('bottle_at_pump')).toBe(true);
    modes.setRuleMode('bottle_at_pump', 'live');
    modes.setRuleMode('restricted_zone_entry', 'shadow');
    expect(rows()).toEqual([{ type: 'bottle_at_pump', mode: 'live' }, { type: 'restricted_zone_entry', mode: 'shadow' }]);
    expect(modes.isShadowRule('bottle_at_pump')).toBe(false);
    modes.setRuleMode('bottle_at_pump', 'shadow');
    modes.setRuleMode('restricted_zone_entry', 'live');
    expect(rows()).toEqual([]);
  });
});
