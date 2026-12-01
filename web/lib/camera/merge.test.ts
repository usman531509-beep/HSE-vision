import { describe, expect, it } from 'vitest';
import { mergeRepeats, type Occurrence } from './merge';
import type { RawEvent } from './types';

const T0 = Date.parse('2026-12-01T10:00:00Z');
const ev = (over: Partial<RawEvent> = {}): RawEvent => ({
  id: 'x', cameraId: 'CAM 1', videoId: 'live-0000aaaa', type: 'possible_missing_ppe', description: 'd', t: 0, frame: 0, confidence: 0.7, trackId: 0, ...over,
});
/** An occurrence `s` seconds after T0. */
const at = (s: number, over: Partial<RawEvent> = {}, live = true): Occurrence => ({ event: ev({ id: `e${s}`, ...over }), at: T0 + s * 1000, live });

describe('mergeRepeats (FR-C2)', () => {
  it('makes one event of five repeats within the window, across live clips', () => {
    const out = mergeRepeats([0, 30, 60, 90, 120].map((s, i) => at(s, { videoId: `live-0000000${i}` })), 300);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'e0', repeats: 5 });
  });

  it('starts a new event once the window from the first one has passed', () => {
    const out = mergeRepeats([at(0), at(200), at(301), at(400)], 300);
    expect(out.map((e) => [e.id, e.repeats])).toEqual([['e0', 2], ['e301', 2]]);
  });

  it('keeps different rules, areas, gear and cameras apart', () => {
    const out = mergeRepeats([
      at(0), at(10, { type: 'restricted_zone_entry' }), at(20, { cameraId: 'CAM 2' }),
      at(30, { type: 'restricted_zone_entry', zoneId: 'z1' }), at(40, { type: 'restricted_zone_entry', zoneId: 'z2' }),
      at(50, { type: 'possible_missing_ppe', gear: 'helmet' }), at(60, { type: 'possible_missing_ppe', gear: 'vest' }),
    ], 300);
    expect(out).toHaveLength(7);
  });

  it('merges within one upload but never joins two uploads', () => {
    const out = mergeRepeats([
      at(0, { videoId: 'v1' }, false), at(5, { videoId: 'v1' }, false), at(10, { videoId: 'v2' }, false),
    ], 300);
    expect(out.map((e) => [e.videoId, e.repeats])).toEqual([['v1', 2], ['v2', 1]]);
  });

  it('orders by time, so the earliest occurrence is the one kept', () => {
    const out = mergeRepeats([at(100), at(20), at(60)], 300);
    expect(out).toEqual([expect.objectContaining({ id: 'e20', repeats: 3 })]);
  });
});
