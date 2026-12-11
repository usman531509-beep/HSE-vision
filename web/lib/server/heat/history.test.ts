import { beforeAll, describe, expect, it, vi } from 'vitest';

// An in-memory heat database.
vi.stubEnv('HEAT_STORAGE', 'readonly');

let history: typeof import('./history');
let db: typeof import('./db');
beforeAll(async () => {
  history = await import('./history');
  db = await import('./db');
});

describe('alarmCountsSince', () => {
  it('counts each area\'s alarms opened inside the window and leaves the rest out', () => {
    const add = db.heatDb().prepare('INSERT INTO alarms (sensor_id, area, band, peak, opened_at) VALUES (?, ?, ?, ?, ?)');
    add.run('WB-01', 'Line 2 · Molders', '45/15', 30.5, '2026-03-01T10:00:00.000Z');
    add.run('WB-02', 'Line 2 · Molders', '45/15', 30.5, '2026-07-01T10:00:00.000Z');
    add.run('WB-01', 'Line 2 · Molders', '45/15', 30.5, '2026-08-01T10:00:00.000Z');
    add.run('WB-03', 'Zone 4 · Packing', '45/15', 30.5, '2025-08-01T10:00:00.000Z');
    expect(history.alarmCountsSince('2026-06-01T00:00:00.000Z')).toEqual({ 'Line 2 · Molders': 2 });
  });
});
