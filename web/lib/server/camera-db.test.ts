import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';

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

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('camera database upgrade', () => {
  it('turns existing areas into restricted areas and gives cameras normal site risk', async () => {
    // camera-db reads these when it is first imported, so they are set before the import.
    process.env.CAMERA_DATA_DIR = dir;
    process.env.CAMERA_STORAGE = 'local';
    const db = await import('./camera-db');
    const { cameras, zones, readOnly } = db.listAll();
    expect(readOnly).toBe(false);
    expect(zones).toEqual([expect.objectContaining({ id: 'z-old', kind: 'restricted' })]);
    expect(cameras[0].siteRisk).toBe('normal');
    expect(cameras[0].checkFps).toBe(3);
    // New values are stored and read back.
    db.updateCamera({ ...cameras[0], siteRisk: 'high' });
    db.createZone({ id: 'z-tank', cameraId: 'CAM 1', name: 'Tanks', kind: 'tank_area', points: zones[0].points });
    expect(db.getCamera('CAM 1')?.siteRisk).toBe('high');
    expect(db.listAll().zones.map((z) => z.kind)).toEqual(['restricted', 'tank_area']);
  });
});
