import { describe, expect, it } from 'vitest';
import { incidentAction } from './decisions';
import { liveOnly, modeOf, ruleStats, ruleType } from './rule-modes';
import { needsResponse, queueOrder } from './triage';
import type { CameraEvent, Video } from './types';

const video: Video = { id: 'v', cameraId: 'C', fileName: 'f', src: '', recordedAt: '', startedAt: '2026-12-01T10:00:00.000Z', durationS: 30, fps: 25, status: 'completed' };
const ev = (over: Partial<CameraEvent>): CameraEvent => ({
  id: 'e', cameraId: 'C', videoId: 'v', type: 'possible_missing_ppe', description: '', t: 0, frame: 0, confidence: 0.8, trackId: 0, repeats: 1, review: 'needs_review', ...over,
});

describe('incidents from decisions (FR-D6)', () => {
  it('files one incident when a live event is accepted or escalated, once', () => {
    expect(incidentAction('confirmed', false, null)).toBe('create');
    expect(incidentAction('escalated', false, null)).toBe('create');
    // Accepted again (or escalated after accepting): the same incident is updated, not a second one.
    expect(incidentAction('escalated', false, { status: 'open' })).toBe('refresh');
  });

  it('never files one for a shadow rule', () => {
    expect(incidentAction('confirmed', true, null)).toBe('none');
    expect(incidentAction('escalated', true, null)).toBe('none');
  });

  it('removes an untouched incident on undo, keeps one someone started on', () => {
    expect(incidentAction('needs_review', false, { status: 'open' })).toBe('remove');
    expect(incidentAction('false_alarm', false, { status: 'open' })).toBe('remove');
    expect(incidentAction('needs_review', false, { status: 'investigating' })).toBe('keep_undone');
    expect(incidentAction('needs_review', true, { status: 'closed' })).toBe('keep_undone');
    expect(incidentAction('needs_review', false, null)).toBe('none');
    expect(incidentAction('merged', false, null)).toBe('none');
  });
});

describe('shadow mode (FR-C4)', () => {
  it('treats a use case as live unless it is put in shadow, by the detected rule', () => {
    expect(modeOf({}, 'restricted_zone_entry')).toBe('live');
    expect(modeOf({ restricted_zone_entry: 'shadow' }, 'restricted_zone_entry')).toBe('shadow');
    expect(ruleType(ev({ type: 'possible_missing_ppe', detectedType: 'restricted_zone_entry' }))).toBe('restricted_zone_entry');
  });

  it('gives shadow events no timer and queues them after open live events', () => {
    expect(needsResponse(ev({}))).toBe(true);
    expect(needsResponse(ev({ shadow: true }))).toBe(false);
    const q = queueOrder([
      ev({ id: 'decided', review: 'confirmed', decidedAt: '2026-12-01T10:05:00.000Z' }),
      ev({ id: 'shadow-area', type: 'restricted_zone_entry', shadow: true }),   // would be first if it were live
      ev({ id: 'live-ppe', type: 'possible_missing_ppe' }),
    ], () => video, (e) => e.confidence);
    expect(q.map((e) => e.id)).toEqual(['live-ppe', 'shadow-area', 'decided']);
  });

  it('leaves shadow events out of totals but counts their decisions per rule', () => {
    const events = [
      ev({ id: 'a', shadow: true, review: 'confirmed' }),
      ev({ id: 'b', shadow: true, review: 'false_alarm', reason: 'Not a violation' }),
      ev({ id: 'c', shadow: true, review: 'escalated' }),
      ev({ id: 'd', type: 'restricted_zone_entry' }),
    ];
    expect(liveOnly(events).map((e) => e.id)).toEqual(['d']);
    expect(ruleStats(events)).toEqual({ possible_missing_ppe: { accepted: 2, rejected: 1, open: 0 }, restricted_zone_entry: { accepted: 0, rejected: 0, open: 1 } });
  });
});
