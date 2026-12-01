import { describe, expect, it } from 'vitest';
import { parseCamera, parseZone } from './validate';

const points = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
const camera = { name: 'Bay', area: '', requiredGear: [], confirmFrames: 12, streamUrl: '' };

describe('area and camera validation (FR-B2, C3)', () => {
  it('takes an area kind, defaults a missing one to restricted, and refuses unknown kinds', () => {
    expect(parseZone({ name: 'Bay 1', kind: 'decant', points })).toMatchObject({ ok: true, value: { kind: 'decant' } });
    expect(parseZone({ name: 'Bay 1', points })).toMatchObject({ ok: true, value: { kind: 'restricted' } });
    expect(parseZone({ name: 'Bay 1', kind: 'car_park', points }).ok).toBe(false);
  });

  it('takes a site risk, defaults a missing one to normal, and refuses unknown levels', () => {
    expect(parseCamera('C', { ...camera, siteRisk: 'high' })).toMatchObject({ ok: true, value: { siteRisk: 'high' } });
    expect(parseCamera('C', camera)).toMatchObject({ ok: true, value: { siteRisk: 'normal' } });
    expect(parseCamera('C', { ...camera, siteRisk: 'extreme' }).ok).toBe(false);
  });
});
