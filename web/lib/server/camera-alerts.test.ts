import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'camera-alerts-'));
// camera-db reads these when it is first imported; no chat link, so messages are only logged.
process.env.CAMERA_DATA_DIR = dir;
process.env.CAMERA_STORAGE = 'local';
vi.stubEnv('ALERT_WEBHOOK', '');
vi.stubEnv('HEAT_ALERT_WEBHOOK', '');
vi.spyOn(console, 'info').mockImplementation(() => {});

afterAll(async () => {
  // Windows will not delete a database file that is still open.
  (await import('./camera-db')).cameraDb().close();
  rmSync(dir, { recursive: true, force: true });
});

describe('camera alert messages', () => {
  it('walks a live event up the ladder once per step and stops at a decision', async () => {
    const db = await import('./camera-db');
    const { checkCameraAlerts, listCameraAlerts, cameraAlertSummary } = await import('./camera-alerts');
    // A live clip with the vehicle ramp sample's tracks: a car in the walkway, high severity (15 min to respond).
    const sample = db.getVideo('v-ramp')!;
    const end = Date.now();
    db.insertVideo({ ...sample, id: 'live-test', status: 'uploaded' }, new Date(end).toISOString());
    db.updateVideo('live-test', { status: 'completed', tracks: sample.tracks, objects: sample.objects, gear: sample.gear });
    const event = db.listEvents().find((e) => e.videoId === 'live-test')!;
    expect(event.type).toBe('vehicle_in_walkway');
    const raised = Date.parse(db.getVideo('live-test')!.startedAt!) + event.t * 1000;
    const min = (m: number) => raised + m * 60_000;
    const sent = () => (listCameraAlerts().messages[event.id] ?? []).map((m) => [m.role, m.status]);

    await checkCameraAlerts(min(1), 'http://site');
    await checkCameraAlerts(min(2), 'http://site');   // nothing new is due
    expect(sent()).toEqual([['Area supervisor', 'logged']]);
    expect(listCameraAlerts().channel).toBe('log');
    // The sample's own event is not from a live camera, so nobody is told about it.
    expect(Object.keys(listCameraAlerts().messages)).toEqual([event.id]);

    await checkCameraAlerts(min(16), 'http://site');
    expect(sent()).toEqual([['Area supervisor', 'logged'], ['Site HSE officer', 'logged']]);
    expect(cameraAlertSummary(min(16))).toEqual({ late: 1, escalated: 1 });

    db.setReview(event.id, { review: 'confirmed' });
    await checkCameraAlerts(min(40), 'http://site');
    expect(sent()).toHaveLength(2);
    expect(cameraAlertSummary(min(40))).toEqual({ late: 0, escalated: 0 });
  });
});
