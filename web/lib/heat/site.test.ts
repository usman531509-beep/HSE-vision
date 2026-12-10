import { describe, expect, it } from 'vitest';
import { fmtClock } from './dates';
import { areas, SHIFTS } from './data';
import { exposureOf, liveShift, scoreCell, slotTime } from './engine';
import { snapshot } from './gateway';
import { fixtureSeries } from './fixture';
import type { WeatherSeries } from './outlook/series';
import { PLAN_HOURS, siteClock, siteForecast, type SiteForecast } from './site';
import { forecastWbgt, peakHour } from './wbgt';
import { wbgtHours } from './weather-wbgt';

/** Karachi is UTC+5 all year: 13:30 UTC is 18:30 on site. */
const AT = Date.parse('2026-06-02T13:30:00Z');
/** Temperature climbs a tenth of a degree an hour, so every hour is a little hotter than the last and slices are easy to tell apart. */
const series = (start: string, days: number): WeatherSeries => fixtureSeries({ start, days, temp: (h) => 20 + h / 10 });

describe('siteClock', () => {
  it('reads the date and hour in the site time zone, not the machine one', () => {
    expect(siteClock(AT)).toEqual({ date: '2026-06-02', hour: 18.5 });
    // 20:00 UTC is already the next day on site.
    expect(siteClock(Date.parse('2026-06-02T20:00:00Z')).date).toBe('2026-06-03');
  });
});

describe('fmtClock', () => {
  it('prints the site clock with or without seconds', () => {
    expect(fmtClock(18.5)).toBe('18:30');
    expect(fmtClock(7 + 5 / 60 + 9 / 3600, true)).toBe('07:05:09');
    expect(fmtClock(24.25)).toBe('00:15');
    // Seconds built from fractions must not lose one to floating point.
    expect(fmtClock(14 + 23 / 60 + 21 / 3600, true)).toBe('14:23:21');
  });
});

describe('siteForecast', () => {
  it('starts today at 00:00 and covers today and tomorrow', () => {
    const f = siteForecast(series('2026-06-02', 7), AT);
    expect(f.start).toBe('2026-06-02');
    expect(f.now).toBe(18.5);
    expect(f.wbgt.sun).toHaveLength(PLAN_HOURS);
    expect(f.wbgt.shade[0]).toBe(wbgtHours(series('2026-06-02', 7), 0, 1).shade[0]);
  });
  it('cuts a series cached before midnight forward to today', () => {
    const f = siteForecast(series('2026-06-01', 7), AT);
    expect(f.start).toBe('2026-06-02');
    const s = series('2026-06-01', 7);
    expect(f.wbgt.shade[0]).toBe(wbgtHours(s, 24, 1).shade[0]);
    expect(f.wbgt.shade[0]).toBeGreaterThan(wbgtHours(s, 0, 1).shade[0]);
  });
  it('refuses a series that cannot cover today and tomorrow', () => {
    expect(() => siteForecast(series('2026-06-02', 1), AT)).toThrow();
    expect(() => siteForecast(series('2026-06-03', 7), AT)).toThrow();
  });
});

describe('engine on the live clock', () => {
  const site: SiteForecast = siteForecast(series('2026-06-02', 7), AT);
  const [a, b, c] = SHIFTS;

  it('marks shifts past, now and next from the site time', () => {
    expect([a, b, c].map((s) => slotTime(0, s, site.now))).toEqual(['past', 'now', 'next']);
    expect(liveShift(site.now).id).toBe('B');
    // Before 06:00 the running night shift began yesterday, so the next one to start is live.
    expect(liveShift(3).id).toBe('A');
  });
  it('scores the current shift from the hours still ahead', () => {
    const cell = scoreCell(areas[0], 0, b, {}, site);
    expect(cell.time).toBe('now');
    // Temperature rises every hour in the fixture, so the hottest hour left is the shift's last.
    expect(cell.peakHour).toBe(b.start + 7);
    expect(cell.wbgt).toBeCloseTo(forecastWbgt(site, b.start + 7, exposureOf(areas[0])) + areas[0].offset, 5);
  });
  it('finds each day\'s peak in its own 24 hours', () => {
    expect(peakHour(site, 0)).toBe(23);
    expect(peakHour(site, 1)).toBe(47);
  });
});

describe('sensor gateway', () => {
  it('follows the live forecast at the site time', () => {
    const snap = snapshot(AT, series('2026-06-02', 7));
    expect(snap.at).toBe('18:30:00');
    expect(Object.values(snap.values).every(Number.isFinite)).toBe(true);
  });
});
