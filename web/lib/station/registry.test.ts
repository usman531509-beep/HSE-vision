import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Camera, Video } from '../camera/types';

/* The station pack switched on and off through NEXT_PUBLIC_STATION_PACK. The registry reads the flag when it is first
   imported, so each case resets the modules and imports them again. */
async function load(flag: string | undefined) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_STATION_PACK', flag);
  const [labels, rules, packs, results, validate] = await Promise.all([
    import('../camera/labels'), import('../camera/rules'), import('../camera/packs'), import('../server/pack-results'), import('../server/validate'),
  ]);
  return { ...labels, ...rules, ...packs, ...results, ...validate };
}

afterEach(() => { vi.unstubAllEnvs(); });

const camera: Camera = { id: 'CAM 1', name: 'Bay 1', area: '', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: 3, liveOn: true };
const video: Video = {
  id: 'live-0000abcd', cameraId: camera.id, fileName: 'clip.mp4', src: '', recordedAt: 'now', durationS: 30, fps: 25, status: 'completed',
  tracks: { fps: 3, w: 1280, h: 720, frames: [[0, []]] },
  sop: { checked: ['smoking'], events: [{ type: 'smoking', t: 4, confidence: 0.8, since_s: 0, box: [0, 0, 10, 10] }] },
};
const points = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
const serviceSop = { sop: { unloading: true, detections: [], rules: [{ type: 'no_cones', state: 'broken', since_s: 3, need_s: 30 }] } };

describe('station pack registry', () => {
  it('is on by default: lists its event types and area kinds and turns SOP findings into events', async () => {
    const m = await load(undefined);
    expect(m.PACKS.map((p) => p.id)).toEqual(['station']);
    expect(m.EVENT_TYPES).toEqual(expect.arrayContaining(['restricted_zone_entry', 'smoking', 'tank_area_entry']));
    expect(m.ZONE_KINDS).toEqual(['restricted', 'walkway', 'tank_area', 'generator', 'decant', 'pump_island']);
    expect(m.buildEvents(video, camera, []).map((e) => e.id)).toEqual(['live-0000abcd:sop:smoking:0']);
    expect(m.PACK_RESULT_KEYS).toEqual(['sop']);
    expect(m.packResults({ sop: video.sop, gear: {} })).toEqual({ sop: video.sop });
    expect(m.packLiveStatus(serviceSop).sop?.rules[0]).toMatchObject({ type: 'no_cones', state: 'broken', sinceS: 3, needS: 30 });
    expect(m.parseZone({ name: 'Bay', kind: 'decant', points }).ok).toBe(true);
  });

  it('when off: lists only core types and kinds, raises no SOP events and drops SOP results', async () => {
    const m = await load('off');
    expect(m.PACKS).toEqual([]);
    expect(m.EVENT_TYPES).toEqual(['restricted_zone_entry', 'possible_missing_ppe', 'vehicle_in_walkway']);
    expect(m.EVENT_GROUPS).toEqual([]);
    expect(m.ZONE_KINDS).toEqual(['restricted', 'walkway']);
    expect(m.buildEvents(video, camera, [])).toEqual([]);
    expect(m.PACK_RESULT_KEYS).toEqual([]);
    expect(m.packResults({ sop: video.sop })).toEqual({});
    expect(m.packLiveStatus(serviceSop)).toEqual({});
    expect(m.parseZone({ name: 'Bay', kind: 'decant', points }).ok).toBe(false);
    expect(m.parseReview({ review: 'confirmed', reclass: 'smoking' }).ok).toBe(false);
  });

  it('when off, still shows stored station events and areas, by name', async () => {
    const m = await load('off');
    expect(m.eventDef('tank_area_entry')).toMatchObject({ label: 'tank area entry', severity: 'medium' });
    expect(m.zoneKindDef('decant')).toMatchObject({ label: 'decant' });
    // A stored tank area raises nothing while the pack is off.
    const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    const walker: Video = { ...video, sop: undefined, tracks: { fps: 3, w: 1280, h: 720, frames: [[0, [[7, 40, 10, 20, 40, 0.8]]], [0.33, [[7, 40, 10, 20, 40, 0.8]]], [0.67, [[7, 40, 10, 20, 40, 0.8]]]] } };
    expect(m.buildEvents(walker, camera, [{ id: 'z', cameraId: camera.id, name: 'Tanks', kind: 'tank_area', points: square }])).toEqual([]);
  });
});
