import { describe, expect, it } from 'vitest';
import { levelOf, PLANTS, sectionsFor, valueAt, type LiveSensor } from './live';

const every = PLANTS.flatMap((p) => sectionsFor(p.key)).flatMap((s) => s.sensors);

describe('live sensors', () => {
  it('gives every mapped sensor a profile', () => {
    expect(every.filter((s) => !s.profile).map((s) => s.id)).toEqual([]);
  });

  it('includes the shared utilities in every plant', () => {
    for (const p of PLANTS) expect(sectionsFor(p.key).some((s) => s.name === 'Boiler house')).toBe(true);
  });

  it('gives every sensor a unique id', () => {
    expect(new Set(every.map((s) => s.id)).size).toBe(every.length);
  });

  it('reads normal without an excursion', () => {
    for (const s of every) for (const t of [0, 13, 77]) expect(levelOf(s.profile, valueAt(s, t)), s.id).toBe('normal');
  });

  it('reaches warning at f 0.8 and alarm at f 1.2', () => {
    const numeric = every.filter((s): s is LiveSensor => !('events' in s.profile));
    for (const s of numeric) {
      expect(levelOf(s.profile, valueAt(s, 20, { start: 0, seconds: 40, f: 0.8 })), s.id).toBe('warn');
      expect(levelOf(s.profile, valueAt(s, 20, { start: 0, seconds: 40, f: 1.2 })), s.id).toBe('alarm');
    }
  });

  it('raises event sensors to their worst state during an excursion', () => {
    const events = every.filter((s) => 'events' in s.profile && s.profile.events.some(([, l]) => l === 'alarm'));
    for (const s of events) expect(levelOf(s.profile, valueAt(s, 20, { start: 0, seconds: 40, f: 1.2 })), s.id).toBe('alarm');
  });
});
