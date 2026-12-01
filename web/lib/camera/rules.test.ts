import { describe, expect, it } from 'vitest';
import { CHECK_FPS } from './constants';
import { buildEvents } from './rules';
import type { Camera, TrackBox, Video, Zone } from './types';

const camera: Camera = { id: 'CAM 1', name: 'Bay 1', area: 'Store', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default };
// A square area on the floor at 0..100; person-7 stands with feet at (50, 50) for three samples.
const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
const zone: Zone = { id: 'z-store', cameraId: camera.id, name: 'My store', kind: 'restricted', points: square };
const inside: TrackBox = [7, 40, 10, 20, 40, 0.8];
const walker: Video = {
  id: 'live-0000abcd', cameraId: camera.id, fileName: 'clip.mp4', src: '', recordedAt: 'now', durationS: 30, fps: 25, status: 'completed',
  tracks: { fps: 3, w: 1280, h: 720, frames: [[0, [inside]], [0.33, [inside]], [0.67, [inside]]] },
};

describe('buildEvents: restricted areas (FR-B2)', () => {
  it('raises a restricted-area entry with a stable id', () => {
    const [entry] = buildEvents(walker, camera, [zone]);
    expect(entry).toMatchObject({ id: 'live-0000abcd:zone:z-store:7:0', type: 'restricted_zone_entry', zoneId: 'z-store', trackId: 7 });
    expect(entry.description).toBe('person-7 entered My store');
  });

  it('ignores areas of other cameras', () => {
    expect(buildEvents(walker, camera, [{ ...zone, cameraId: 'CAM 2' }])).toEqual([]);
  });

  it('raises nothing for an area of a kind no pack in use knows', () => {
    expect(buildEvents(walker, camera, [{ ...zone, kind: 'retired_kind' as never }])).toEqual([]);
  });
});
