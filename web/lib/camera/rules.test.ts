import { describe, expect, it } from 'vitest';
import { CHECK_FPS } from './constants';
import { buildEvents } from './rules';
import type { Camera, ObjectBox, TrackBox, Video, Zone } from './types';

const camera: Camera = { id: 'CAM 1', name: 'Bay 1', area: 'Store', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true };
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

describe('buildEvents: walkways', () => {
  const walkway: Zone = { ...zone, id: 'z-walk', name: 'Main walkway', kind: 'walkway' };
  // car-2 with its wheels at (50, 90): inside the square. motorcycle-5 at (500, 500): outside.
  const car: ObjectBox = [2, 20, 50, 60, 40, 0.9, 'car'];
  const bike: ObjectBox = [5, 480, 460, 40, 40, 0.8, 'motorcycle'];
  const bottle: ObjectBox = [9, 40, 60, 10, 30, 0.7, 'bottle'];
  const withObjects = (samples: ObjectBox[][]): Video => ({
    ...walker,
    objects: { fps: 3, w: 1280, h: 720, classes: ['car', 'motorcycle', 'bottle'], frames: samples.map((b, i): [number, ObjectBox[]] => [i / 3, b]) },
  });

  it('raises a vehicle event with the vehicle boxed, not a person', () => {
    const events = buildEvents(withObjects([[car, bike], [car, bike], [car]]), camera, [walkway]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: 'live-0000abcd:zone:z-walk:vehicle-2:0', type: 'vehicle_in_walkway', zoneId: 'z-walk', trackId: 0,
      box: [20, 50, 60, 40], confidence: 0.9, t: 0, description: 'car-2 entered Main walkway',
    });
  });

  it('does not raise for people walking in a walkway', () => {
    expect(buildEvents(withObjects([[], [], []]), camera, [walkway])).toEqual([]);
  });

  it('ignores bottles and vehicles seen for less than the confirm time', () => {
    // A 1 s confirm time (25 frames at 25 fps) needs 3 samples at 3 a second; the car is seen in only 1.
    const strict = { ...camera, confirmFrames: 25 };
    expect(buildEvents(withObjects([[bottle], [bottle], [bottle]]), strict, [walkway])).toEqual([]);
    expect(buildEvents(withObjects([[car], [], [], [], [], []]), strict, [walkway])).toEqual([]);
  });

  it('does not check vehicles against restricted areas, nor people against walkways', () => {
    expect(buildEvents(withObjects([[car], [car], [car]]), camera, [zone]).map((e) => e.type)).toEqual(['restricted_zone_entry']);
  });

  it('adds nothing for videos analysed before objects were tracked', () => {
    expect(buildEvents(walker, camera, [walkway])).toEqual([]);
  });
});
