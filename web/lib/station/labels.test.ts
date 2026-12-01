import { describe, expect, it } from 'vitest';
import { EVENT_GROUPS, groupOf, ruleOf } from '../camera/labels';
import { dueAt, severityOf } from '../camera/triage';
import type { CameraEvent, Video } from '../camera/types';
import { parseReview, parseZone } from '../server/validate';
import { isSop, SOP_GROUP } from './labels';

const START = '2026-12-01T10:00:00.000Z';
const video: Video = { id: 'v', cameraId: 'C', fileName: 'f', src: '', recordedAt: '', startedAt: START, durationS: 30, fps: 25, status: 'completed' };
const ev = (over: Partial<CameraEvent>): CameraEvent => ({
  id: 'e', cameraId: 'C', videoId: 'v', type: 'no_vest', description: '', t: 0, frame: 0, confidence: 0.8, trackId: 0, repeats: 1, review: 'needs_review', ...over,
});
const at = (min: number) => Date.parse(START) + min * 60_000;

describe('station event types in the camera core', () => {
  it('gives each station use case a severity and a response deadline from it', () => {
    expect(severityOf('fire_smoke')).toBe('critical');
    expect(severityOf('no_vest')).toBe('high');
    expect(severityOf('tank_area_entry')).toBe('high');
    expect(severityOf('generator_entry')).toBe('high');
    expect(dueAt(ev({ type: 'fire_smoke', t: 60 }), video)).toBe(at(1 + 5));
    expect(dueAt(ev({}), video)).toBe(at(15));
  });

  it('groups the SOP rules into one filter, words them as the rule, and leaves area entries out', () => {
    expect(EVENT_GROUPS).toEqual([SOP_GROUP]);
    expect(groupOf('smoking')).toBe(SOP_GROUP);
    expect(groupOf('tank_area_entry')).toBeUndefined();
    expect(isSop('spill')).toBe(true);
    expect(isSop('tank_area_entry')).toBe(false);
    expect(ruleOf(ev({ type: 'no_cones' }), [])).toBe('Cones or barriers on at least 2 sides of the tanker');
  });

  it('accepts station area kinds and station types to reclassify as', () => {
    const points = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(parseZone({ name: 'Bay 1', kind: 'decant', points })).toMatchObject({ ok: true, value: { kind: 'decant' } });
    expect(parseReview({ review: 'confirmed', reclass: 'smoking' })).toEqual({ ok: true, value: { review: 'confirmed', reclass: 'smoking' } });
  });
});
