import { describe, expect, it } from 'vitest';
import { areas, SHIFTS } from './data';
import { scoreCell, scoreFrom, WEIGHTS } from './engine';
import { fixtureSeries } from './fixture';
import { historyNote } from './history';
import { siteForecast } from './site';

const AT = Date.parse('2026-06-02T13:30:00Z');
const site = siteForecast(fixtureSeries({ start: '2026-06-02', days: 7, temp: 30 }), AT);
// Press 3 has a small baseline, so extra alarms visibly raise its history part before it hits 100.
const area = areas.find((a) => a.zone === 'Press 3') ?? areas[0];

describe('incident history', () => {
  it('adds the past year\'s real heat alarms to last summer\'s baseline', () => {
    const base = scoreFrom(area, 28);
    const withAlarms = scoreFrom(area, 28, [], 2);
    expect(withAlarms.parts.history).toBe(base.parts.history * (area.lastSummer + 2) / area.lastSummer);
    // Heat and work are untouched, so only the history part moves the score.
    const { heat, work, history } = withAlarms.parts;
    expect([heat, work]).toEqual([base.parts.heat, base.parts.work]);
    expect(withAlarms.score).toBe(Math.round(heat * WEIGHTS.heat + work * WEIGHTS.work + history * WEIGHTS.history));
  });
  it('reads the alarm counts from the site forecast, and says so', () => {
    const shift = SHIFTS[2];
    const before = scoreCell(area, 1, shift, {}, site);
    const after = scoreCell(area, 1, shift, {}, { ...site, alarms: { [area.zone]: 2 } });
    expect(before.alarms).toBeUndefined();
    expect(after.alarms).toBe(2);
    expect(after.parts.history).toBeGreaterThan(before.parts.history);
    // Loaded but none for this area: counted as zero, not unknown.
    expect(scoreCell(area, 1, shift, {}, { ...site, alarms: {} }).alarms).toBe(0);
    expect(historyNote(area.lastSummer, after.alarms)).toBe(`${area.lastSummer} last summer · 2 heat alarms in the past year`);
    expect(historyNote(4)).toBe('4 last summer');
  });
});
