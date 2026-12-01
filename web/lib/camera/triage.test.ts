import { describe, expect, it } from 'vitest';
import { parseReview } from '../server/validate';
import { dueAt, priority, priorityContexts, queueOrder, SEVERITY_OF, timeLeft, type PriorityContext } from './triage';
import type { Camera, CameraEvent, Video } from './types';

const START = '2026-12-01T10:00:00.000Z';
const video: Video = { id: 'v', cameraId: 'C', fileName: 'f', src: '', recordedAt: '', startedAt: START, durationS: 30, fps: 25, status: 'completed' };
const ev = (over: Partial<CameraEvent>): CameraEvent => ({
  id: 'e', cameraId: 'C', videoId: 'v', type: 'no_vest', description: '', t: 0, frame: 0, confidence: 0.8, trackId: 0, repeats: 1, review: 'needs_review', ...over,
});
const at = (min: number) => Date.parse(START) + min * 60_000;
const plain: PriorityContext = { siteRisk: 'normal', acceptedBefore: 0 };
const byConfidence = (e: CameraEvent) => e.confidence;

describe('triage', () => {
  it('gives each use case a severity and a response deadline from it', () => {
    expect(SEVERITY_OF.fire_smoke).toBe('critical');
    expect(SEVERITY_OF.no_vest).toBe('high');
    expect(dueAt(ev({ type: 'fire_smoke', t: 60 }), video)).toBe(at(1 + 5));
    expect(dueAt(ev({ type: 'no_vest' }), video)).toBe(at(15));
    expect(dueAt(ev({ type: 'possible_missing_ppe' }), video)).toBe(at(60));
  });

  it('orders open events by time left, then priority; decided ones after', () => {
    const q = queueOrder([
      ev({ id: 'decided', review: 'confirmed', type: 'fire_smoke', decidedAt: START }),
      ev({ id: 'ppe', type: 'possible_missing_ppe' }),           // due +60
      ev({ id: 'fire', type: 'fire_smoke', t: 300 }),            // due +10
      ev({ id: 'vest-low', confidence: 0.5 }),                   // due +15
      ev({ id: 'vest-high', confidence: 0.9 }),                  // due +15, higher priority
    ], () => video, byConfidence);
    expect(q.map((e) => e.id)).toEqual(['fire', 'vest-high', 'vest-low', 'ppe', 'decided']);
  });

  it('scores priority from severity, confidence and repeats (capped)', () => {
    expect(priority(ev({ type: 'fire_smoke', confidence: 1 }), plain)).toBe(3);
    expect(priority(ev({ confidence: 0.5, repeats: 3 }), plain)).toBe(1.5);
    expect(priority(ev({ confidence: 0.5, repeats: 50 }), plain)).toBe(2);
  });

  it('scales priority by site risk and by accepted history (capped)', () => {
    const e = ev({ confidence: 0.5 });   // severity 2 × 0.5 = 1
    expect(priority(e, { siteRisk: 'low', acceptedBefore: 0 })).toBe(0.8);
    expect(priority(e, { siteRisk: 'high', acceptedBefore: 0 })).toBe(1.3);
    expect(priority(e, { siteRisk: 'normal', acceptedBefore: 2 })).toBe(1.2);
    expect(priority(e, { siteRisk: 'high', acceptedBefore: 20 })).toBe(1.95);
  });

  it('counts only earlier accepted events of the same rule on the same camera within 30 days', () => {
    const cameras: Camera[] = [{ id: 'C', name: 'c', area: '', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'high', checkFps: 3 }];
    const days = (d: number) => d * 86_400;
    const now = ev({ id: 'now', t: days(40) });
    const events = [
      now,
      ev({ id: 'accepted', review: 'confirmed', t: days(35) }),
      ev({ id: 'accepted-2', review: 'confirmed', t: days(20) }),
      ev({ id: 'too-old', review: 'confirmed', t: days(5) }),
      ev({ id: 'rejected', review: 'false_alarm', t: days(36) }),
      ev({ id: 'later', review: 'confirmed', t: days(41) }),
      ev({ id: 'other-rule', review: 'confirmed', type: 'no_cones', t: days(39) }),
      ev({ id: 'other-camera', review: 'confirmed', cameraId: 'D', t: days(39) }),
    ];
    const contextOf = priorityContexts(events, cameras, () => video);
    expect(contextOf(now)).toEqual({ siteRisk: 'high', acceptedBefore: 2 });
    // A camera that no longer exists falls back to normal risk.
    expect(contextOf(events[7]).siteRisk).toBe('normal');
  });

  it('gives area entries of the tank and generator a high severity', () => {
    expect(SEVERITY_OF.tank_area_entry).toBe('high');
    expect(SEVERITY_OF.generator_entry).toBe('high');
  });

  it('says how much time is left or how late it is', () => {
    expect(timeLeft(at(10), at(6))).toEqual({ text: '4 min left', late: false });
    expect(timeLeft(at(10), at(22))).toEqual({ text: '12 min late', late: true });
  });
});

describe('review decisions (FR-D3)', () => {
  it('needs a known reason to reject and a target to merge', () => {
    expect(parseReview({ review: 'false_alarm' }).ok).toBe(false);
    expect(parseReview({ review: 'false_alarm', reason: 'Not a violation' })).toEqual({ ok: true, value: { review: 'false_alarm', reason: 'Not a violation' } });
    expect(parseReview({ review: 'merged' }).ok).toBe(false);
    expect(parseReview({ review: 'merged', mergedInto: 'x' })).toMatchObject({ ok: true, value: { mergedInto: 'x' } });
  });

  it('keeps a reclassification, refuses unknown types, and drops fields that do not apply', () => {
    expect(parseReview({ review: 'confirmed', reclass: 'smoking', reason: 'Other' })).toEqual({ ok: true, value: { review: 'confirmed', reclass: 'smoking' } });
    expect(parseReview({ review: 'confirmed', reclass: 'teleport' }).ok).toBe(false);
    expect(parseReview({ review: 'later' }).ok).toBe(false);
  });
});
