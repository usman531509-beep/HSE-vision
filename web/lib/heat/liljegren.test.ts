import { describe, expect, it } from 'vitest';
import { liljegren, type Weather } from './liljegren';
import { cosZenith } from './solar';

const summerNoon: Weather = { temp: 35, rh: 50, wind: 2, pressure: 1010, solar: 900, direct: 0.8, cosZenith: 0.95 };

describe('liljegren', () => {
  it('gives the textbook range for a hot sunny noon, built as 0.7 Tnwb + 0.2 Tg + 0.1 Ta', () => {
    const r = liljegren(summerNoon);
    expect(r.wbgt).toBeGreaterThan(31);
    expect(r.wbgt).toBeLessThan(35);
    expect(r.globe).toBeGreaterThan(45);
    expect(r.wbgt).toBeCloseTo(0.7 * r.wetBulb + 0.2 * r.globe + 0.1 * summerNoon.temp, 6);
  });
  it('reads lower in the shade, and lower again with more wind', () => {
    const sun = liljegren(summerNoon).wbgt;
    const shade = liljegren({ ...summerNoon, solar: 0 }).wbgt;
    expect(shade).toBeLessThan(sun - 3);
    expect(liljegren({ ...summerNoon, wind: 5 }).wbgt).toBeLessThan(sun);
  });
  it('rises with humidity', () => {
    expect(liljegren({ ...summerNoon, rh: 80 }).wbgt).toBeGreaterThan(liljegren(summerNoon).wbgt + 3);
  });
  it('ignores sunshine once the sun is down', () => {
    const night = { ...summerNoon, cosZenith: -0.3 };
    expect(liljegren(night).wbgt).toBeCloseTo(liljegren({ ...night, solar: 0 }).wbgt, 6);
  });
  it('stays below air temperature in dry shade', () => {
    expect(liljegren({ ...summerNoon, rh: 20, solar: 0 }).wbgt).toBeLessThan(summerNoon.temp);
  });
});

describe('cosZenith', () => {
  it('puts the sun high at Karachi noon in June and below the horizon at midnight', () => {
    // Solar noon in Karachi is about 12:30 local, 07:30 UTC; the sun is then ~1.5° from overhead in late June.
    expect(cosZenith(24.86, 67.01, Date.parse('2026-06-21T07:30:00Z'))).toBeGreaterThan(0.99);
    expect(cosZenith(24.86, 67.01, Date.parse('2026-06-21T19:30:00Z'))).toBeLessThan(0);
  });
  it('is lower at the December noon', () => {
    const dec = cosZenith(24.86, 67.01, Date.parse('2026-12-21T07:30:00Z'));
    // 90° - 24.9° - 23.4° ≈ 41.7° elevation.
    expect(Math.asin(dec) * (180 / Math.PI)).toBeCloseTo(41.7, 0);
  });
});
