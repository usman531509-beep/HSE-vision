import { describe, expect, it } from 'vitest';
import { CHECK_FPS } from './constants';
import { buildEvents } from './rules';
import type { Camera, SopFinding, Video } from './types';

const camera: Camera = { id: 'CAM 1', name: 'Bay 1', area: 'Forecourt', requiredGear: [], confirmFrames: 12, streamUrl: '', checkFps: CHECK_FPS.default };
const finding = (over: Partial<SopFinding>): SopFinding => ({ type: 'fire_smoke', t: 4, confidence: 0.71, since_s: 0.5, box: [10, 20, 30, 40], ...over });
const video = (events: SopFinding[]): Video => ({
  id: 'live-0000abcd', cameraId: camera.id, fileName: 'clip.mp4', src: '', recordedAt: 'now', durationS: 30, fps: 25, status: 'completed',
  tracks: { fps: 3, w: 1280, h: 720, frames: [[0, []]] },
  sop: { checked: ['fire_smoke', 'no_extinguisher'], events },
});

describe('buildEvents: station SOP findings', () => {
  it('turns each finding into one event with its box, frame and a stable id', () => {
    const [e] = buildEvents(video([finding({})]), camera, []);
    expect(e).toMatchObject({ id: 'live-0000abcd:sop:fire_smoke:0', type: 'fire_smoke', t: 4, frame: 100, confidence: 0.71, trackId: 0, box: [10, 20, 30, 40] });
    expect(e.description).toBe('Fire or smoke');
  });

  it('numbers repeated findings of one rule and says how long a lasting rule was broken', () => {
    const events = buildEvents(video([
      finding({ type: 'no_extinguisher', t: 2, since_s: 30.4 }),
      finding({ t: 9 }),
      finding({ type: 'no_extinguisher', t: 20, since_s: 31 }),
    ]), camera, []);
    expect(events.map((e) => e.id)).toEqual([
      'live-0000abcd:sop:no_extinguisher:0', 'live-0000abcd:sop:fire_smoke:0', 'live-0000abcd:sop:no_extinguisher:1',
    ]);
    expect(events[0].description).toBe('No extinguisher near the tanker, for 30 s');
  });

  it('adds nothing for videos analysed before SOP checks existed', () => {
    expect(buildEvents({ ...video([]), sop: undefined }, camera, [])).toEqual([]);
  });
});
