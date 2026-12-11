import { describe, expect, it } from 'vitest';
import { ROLES } from '../escalation';
import { ESCALATION } from '../heat/alarms';
import { ALERT_MAX_AGE_MS, alertSteps, alertText, dueSteps, nextStep, silentReason } from './alerts';
import type { CameraEvent, Video } from './types';

const START = '2026-12-01T10:00:00.000Z';
const live: Video = { id: 'live-1', cameraId: 'C', fileName: 'f', src: '', recordedAt: '', startedAt: START, durationS: 30, fps: 25, status: 'completed' };
const upload: Video = { ...live, id: 'v-upload' };
// restricted_zone_entry is high severity: 15 min to respond.
const ev = (over: Partial<CameraEvent> = {}): CameraEvent => ({
  id: 'e', cameraId: 'C', videoId: 'live-1', type: 'restricted_zone_entry', description: '', t: 0, frame: 0, confidence: 0.8, trackId: 0, repeats: 1, review: 'needs_review', ...over,
});
const at = (min: number) => Date.parse(START) + min * 60_000;
const levels = (e: CameraEvent, now: number, sent: number[] = []) => dueSteps(e, live, now, new Set(sent)).map((s) => s.level);

describe('camera alert ladder', () => {
  it('names the same people as the heat ladder', () => {
    expect(alertSteps(ev(), live).map((s) => s.role)).toEqual(ESCALATION.map((e) => e.role));
    expect(alertSteps(ev(), live).map((s) => s.short)).toEqual(ROLES.map((r) => r.short));
  });

  it('tells the supervisor at once, the HSE officer at the response time, the plant manager at twice it', () => {
    expect(alertSteps(ev(), live).map((s) => s.at)).toEqual([at(0), at(15), at(30)]);
    expect(levels(ev(), at(0))).toEqual([0]);
    expect(levels(ev(), at(14), [0])).toEqual([]);
    expect(levels(ev(), at(15), [0])).toEqual([1]);
    expect(levels(ev(), at(31), [0, 1])).toEqual([2]);
    expect(levels(ev(), at(60), [0, 1, 2])).toEqual([]);
    // Critical and medium use their own response times.
    expect(alertSteps(ev({ type: 'possible_missing_ppe' }), live).map((s) => s.at)).toEqual([at(0), at(60), at(120)]);
  });

  it('sends every missed step when checked late', () => {
    expect(levels(ev(), at(40))).toEqual([0, 1, 2]);
  });

  it('stops once anyone decides', () => {
    for (const review of ['confirmed', 'false_alarm', 'escalated', 'merged'] as const) {
      expect(levels(ev({ review }), at(40))).toEqual([]);
      expect(nextStep(ev({ review }), live, at(1))).toBeUndefined();
    }
  });

  it('never alerts for shadow rules, uploads or samples', () => {
    expect(levels(ev({ shadow: true }), at(40))).toEqual([]);
    expect(dueSteps(ev({ videoId: upload.id }), upload, at(40), new Set())).toEqual([]);
    expect(dueSteps(ev({ videoId: 'ppe-demo' }), undefined, at(40), new Set())).toEqual([]);
  });

  it('leaves events older than the alert window alone', () => {
    expect(levels(ev(), Date.parse(START) + ALERT_MAX_AGE_MS + 60_000)).toEqual([]);
  });

  it('says who is next, and nothing once the ladder is over', () => {
    expect(nextStep(ev(), live, at(5))).toMatchObject({ short: 'HSE officer', at: at(15) });
    expect(nextStep(ev(), live, at(20))).toMatchObject({ short: 'Plant manager', at: at(30) });
    expect(nextStep(ev(), live, at(30))).toBeUndefined();
  });

  it('writes a plain message that says who it is for', () => {
    expect(alertText({ role: 'Area supervisor', level: 0, place: 'Dock 1 aisle', label: 'Someone in a no-go area', severity: 'High', link: '/camera/triage?event=e' }))
      .toBe('For the Area supervisor. Camera alert at Dock 1 aisle: Someone in a no-go area (High). Please check Triage: /camera/triage?event=e');
  });
});

describe('why an event has no alarm messages', () => {
  it('says why in plain words, and nothing when messages are due', () => {
    expect(silentReason(ev({ shadow: true }), live, at(1))).toMatch(/set to Shadow/);
    expect(silentReason(ev({ videoId: upload.id }), upload, at(1))).toMatch(/recorded video/);
    expect(silentReason(ev({ review: 'confirmed' }), live, at(1))).toMatch(/decided/);
    expect(silentReason(ev(), live, at(0) + ALERT_MAX_AGE_MS + 60_000)).toMatch(/last day/);
    expect(silentReason(ev(), live, at(1))).toBeUndefined();
  });
});
