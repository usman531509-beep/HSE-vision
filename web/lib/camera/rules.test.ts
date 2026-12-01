import { describe, expect, it } from 'vitest';
import { CHECK_FPS } from './constants';
import { buildEvents } from './rules';
import type { Camera, SopFinding, TrackBox, Video, Zone, ZoneKind } from './types';

const camera: Camera = { id: 'CAM 1', name: 'Bay 1', area: 'Forecourt', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default };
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

describe('buildEvents: area kinds (FR-B2)', () => {
  // A square area on the floor at 0..100; person-7 stands with feet at (50, 50) for three samples.
  const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const zone = (kind: ZoneKind, id = `z-${kind}`): Zone => ({ id, cameraId: camera.id, name: `My ${kind}`, kind, points: square });
  const inside: TrackBox = [7, 40, 10, 20, 40, 0.8];
  const walker = (sop: SopFinding[] = []): Video => ({
    ...video(sop), tracks: { fps: 3, w: 1280, h: 720, frames: [[0, [inside]], [0.33, [inside]], [0.67, [inside]]] },
  });

  it('raises an entry event of the right type for restricted, tank and generator areas', () => {
    expect(buildEvents(walker(), camera, [zone('restricted')]).map((e) => e.type)).toEqual(['restricted_zone_entry']);
    const [tank] = buildEvents(walker(), camera, [zone('tank_area')]);
    expect(tank).toMatchObject({ id: 'live-0000abcd:zone:z-tank_area:7:0', type: 'tank_area_entry', zoneId: 'z-tank_area', trackId: 7 });
    expect(buildEvents(walker(), camera, [zone('generator')]).map((e) => e.type)).toEqual(['generator_entry']);
  });

  it('raises nothing for a person in a decant bay or at a pump island', () => {
    expect(buildEvents(walker(), camera, [zone('decant'), zone('pump_island')])).toEqual([]);
  });

  it('names the decant bay or pump island an event happened in', () => {
    const [entry] = buildEvents(walker(), camera, [zone('restricted'), zone('decant')]);
    expect(entry.description).toBe('person-7 entered My restricted, inside My decant (decant bay)');
    // SOP findings are placed by the bottom centre of their box: (50, 60) is inside, (500, 600) is not.
    const [inBay, outside] = buildEvents(walker([finding({ box: [40, 20, 20, 40] }), finding({ t: 9, box: [490, 560, 20, 40] })]), camera, [zone('pump_island')]);
    expect(inBay.description).toBe('Fire or smoke, inside My pump_island (pump island)');
    expect(outside.description).toBe('Fire or smoke');
  });

  it('ignores areas of other cameras', () => {
    expect(buildEvents(walker(), camera, [{ ...zone('tank_area'), cameraId: 'CAM 2' }])).toEqual([]);
  });
});
