import { describe, expect, it } from 'vitest';
import { calibrate, MIN_HOURS, type SensorHour } from './calibration';
import { areas } from './data';
import { exposureOf } from './engine';
import { fixtureSeries } from './fixture';
import { readingsBatch } from './readings';
import { forecastWbgt } from './wbgt';
import { wbgtHours } from './weather-wbgt';

const series = fixtureSeries({ start: '2026-12-01', days: 3, temp: (h) => 24 + (h % 24) / 4 });
const forecast = { wbgt: wbgtHours(series, 0, series.temp.length) };
const molders = areas.find((a) => a.zone === 'Line 2 · Molders')!;

/** Sensor-hour means that sit `gap` above the forecast for Molders, starting 00:00 UTC on Dec 1 (05:00 on site). */
function hoursAbove(gap: number, n: number, sensor = 'WB-01'): SensorHour[] {
  return Array.from({ length: n }, (_, i) => {
    const hour = new Date(Date.parse('2026-12-01T00:00:00Z') + i * 3_600_000).toISOString().slice(0, 13);
    const index = 5 + i + 0.5;
    return { sensor, hour, wbgt: forecastWbgt(forecast, index, exposureOf(molders)) + gap };
  });
}

describe('calibrate', () => {
  it('recovers an area offset from its sensors', () => {
    const m = calibrate(hoursAbove(3.1, 12), series).find((a) => a.zone === molders.zone)!;
    expect(m.hours).toBe(12);
    expect(m.measured).toBeCloseTo(3.1, 5);
    expect(m.spread).toBeCloseTo(0, 5);
  });
  it('offers nothing until enough hours are in', () => {
    const m = calibrate(hoursAbove(3.1, MIN_HOURS - 1), series).find((a) => a.zone === molders.zone)!;
    expect(m.measured).toBeUndefined();
  });
  it('is not dragged by a short hot-spot', () => {
    const data = hoursAbove(2, 12);
    data[3] = { ...data[3], wbgt: data[3].wbgt + 6 };
    expect(calibrate(data, series).find((a) => a.zone === molders.zone)?.measured).toBeCloseTo(2, 5);
  });
  it('averages two sensors in one area into one value per hour', () => {
    const m = calibrate([...hoursAbove(2, 8), ...hoursAbove(4, 8, 'WB-02')], series).find((a) => a.zone === molders.zone)!;
    expect(m.hours).toBe(8);
    expect(m.measured).toBeCloseTo(3, 5);
  });
});

describe('readingsBatch', () => {
  it('accepts a good batch and rejects unknown sensors, broken values and bare times', () => {
    const ok = { sensor: 'WB-01', at: '2026-12-10T09:00:00+05:00', wbgt: 27.4 };
    expect(readingsBatch.safeParse({ readings: [ok] }).success).toBe(true);
    expect(readingsBatch.safeParse({ readings: [{ ...ok, sensor: 'XX-9' }] }).success).toBe(false);
    expect(readingsBatch.safeParse({ readings: [{ ...ok, wbgt: 99 }] }).success).toBe(false);
    expect(readingsBatch.safeParse({ readings: [{ ...ok, at: '2026-12-10 09:00' }] }).success).toBe(false);
    expect(readingsBatch.safeParse({ readings: [] }).success).toBe(false);
  });
});
