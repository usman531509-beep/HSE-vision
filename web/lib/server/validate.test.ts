import { describe, expect, it } from 'vitest';
import { CHECK_FPS } from '../camera/constants';
import { parseCamera, parseCheckFps, parseZone } from './validate';


const points = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
const camera = { name: 'Bay', area: '', requiredGear: [], confirmFrames: 12, streamUrl: '' };

describe('area and camera validation (FR-B2, C3)', () => {
  it('takes an area kind, defaults a missing one to restricted, and refuses unknown kinds', () => {
    expect(parseZone({ name: 'Bay 1', kind: 'restricted', points })).toMatchObject({ ok: true, value: { kind: 'restricted' } });
    expect(parseZone({ name: 'Bay 1', points })).toMatchObject({ ok: true, value: { kind: 'restricted' } });
    expect(parseZone({ name: 'Bay 1', kind: 'car_park', points }).ok).toBe(false);
  });

  it('takes a site risk, defaults a missing one to normal, and refuses unknown levels', () => {
    expect(parseCamera('C', { ...camera, siteRisk: 'high' })).toMatchObject({ ok: true, value: { siteRisk: 'high' } });
    expect(parseCamera('C', camera)).toMatchObject({ ok: true, value: { siteRisk: 'normal' } });
    expect(parseCamera('C', { ...camera, siteRisk: 'extreme' }).ok).toBe(false);
  });
});

describe('parseCheckFps', () => {
  it('accepts whole numbers in range', () => {
    for (let fps = CHECK_FPS.min; fps <= CHECK_FPS.max; fps++) expect(parseCheckFps(fps)).toEqual({ ok: true, value: fps });
  });

  it('uses the default when left out', () => {
    expect(parseCheckFps(undefined)).toEqual({ ok: true, value: CHECK_FPS.default });
    expect(parseCheckFps(null)).toEqual({ ok: true, value: CHECK_FPS.default });
  });

  it('refuses anything else', () => {
    for (const bad of [0, 6, 2.5, -1, '3', NaN, true]) expect(parseCheckFps(bad).ok).toBe(false);
  });
});

describe('parseCamera', () => {
  const body = { name: 'Bay 1', area: '', requiredGear: [], confirmFrames: 12, streamUrl: '' };
  it('carries the check rate', () => {
    const parsed = parseCamera('CAM 1', { ...body, checkFps: 2 });
    expect(parsed.ok && parsed.value.checkFps).toBe(2);
    expect(parseCamera('CAM 1', { ...body, checkFps: 9 }).ok).toBe(false);
  });

  it('carries live on/off, on when left out', () => {
    const off = parseCamera('CAM 1', { ...body, liveOn: false });
    expect(off.ok && off.value.liveOn).toBe(false);
    const unset = parseCamera('CAM 1', body);
    expect(unset.ok && unset.value.liveOn).toBe(true);
    expect(parseCamera('CAM 1', { ...body, liveOn: 'no' }).ok).toBe(false);
  });
});
