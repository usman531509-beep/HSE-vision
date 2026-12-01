import { describe, expect, it } from 'vitest';
import { CHECK_FPS } from '../camera/constants';
import { parseCamera, parseCheckFps } from './validate';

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
});
