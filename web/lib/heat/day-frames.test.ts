import { describe, expect, it } from 'vitest';
import { ALARM_FROM } from './alarms';
import { areas } from './data';
import { frameAt, shiftAt } from './day-frames';
import { exposureOf } from './engine';
import { fixtureSeries } from './fixture';
import { siteForecast } from './site';
import { sunPosition } from './solar';
import { forecastWbgt } from './wbgt';

const DEG = 180 / Math.PI;
const KARACHI = { lat: 24.86, lon: 67.01 };

describe('sunPosition', () => {
  it('puts the Karachi sun due south and about 42° up at solar noon in December', () => {
    // Solar noon in Karachi on 10 December is about 12:25 local (longitude 67° E, equation of time +7 min), 07:25 UTC.
    const noon = sunPosition(KARACHI.lat, KARACHI.lon, Date.parse('2026-12-10T07:25:00Z'));
    expect(noon.elevation * DEG).toBeCloseTo(42, 0);
    expect(Math.abs(noon.azimuth * DEG - 180)).toBeLessThan(3);
  });

  it('has the morning sun in the south-east and the sun below the horizon at night', () => {
    const morning = sunPosition(KARACHI.lat, KARACHI.lon, Date.parse('2026-12-10T04:00:00Z'));
    expect(morning.azimuth * DEG).toBeGreaterThan(110);
    expect(morning.azimuth * DEG).toBeLessThan(170);
    expect(sunPosition(KARACHI.lat, KARACHI.lon, Date.parse('2026-12-10T18:00:00Z')).elevation).toBeLessThan(0);
  });
});

describe('frameAt', () => {
  const series = fixtureSeries({ start: '2026-06-01', days: 3, temp: (h) => 24 + 8 * Math.max(0, Math.sin(((h % 24) - 6) / 12 * Math.PI)), rh: 70, solar: 0 });
  const site = siteForecast(series, Date.parse('2026-06-01T05:00:00Z'));

  it('scores every area from the forecast WBGT at that hour', () => {
    const f = frameAt(site, series, 0, 13.5);
    expect(f.areas.map((a) => a.zone)).toEqual(areas.map((a) => a.zone));
    areas.forEach((a, i) => expect(f.areas[i].wbgt).toBeCloseTo(forecastWbgt(site, 13.5, exposureOf(a)) + a.offset, 6));
  });

  it('is hotter in the afternoon than before dawn, and flags only areas at or over the alarm line', () => {
    const dawn = frameAt(site, series, 0, 4), afternoon = frameAt(site, series, 0, 12);
    expect(afternoon.areas[0].wbgt).toBeGreaterThan(dawn.areas[0].wbgt);
    for (const a of afternoon.areas) expect(a.alarm).toBe(a.wbgt >= ALARM_FROM);
  });

  it('reads tomorrow 24 hours on', () => {
    expect(frameAt(site, series, 1, 3).areas[0].wbgt).toBeCloseTo(forecastWbgt(site, 27, exposureOf(areas[0])) + areas[0].offset, 6);
  });
});

describe('shiftAt', () => {
  it('finds the night shift on both sides of midnight', () => {
    expect([2, 7, 15, 23].map((h) => shiftAt(h).id)).toEqual(['C', 'A', 'B', 'C']);
  });
});
