import { describe, expect, it } from 'vitest';
import { buildStreamUrl, maskStreamUrl, parseStreamSource, PASSWORD_MASK, sourceProblem, unmaskStreamUrl, type StreamSource } from './stream';

const dvr: StreamSource = { kind: 'dvr', host: '192.168.18.10', port: 554, user: 'admin', password: 'p@ss:w/rd', channel: 2, quality: 'main' };

describe('camera stream sources', () => {
  it('builds a Hikvision channel address, escaping the password, and reads it back', () => {
    const url = buildStreamUrl(dvr);
    expect(url).toBe('rtsp://admin:p%40ss%3Aw%2Frd@192.168.18.10:554/Streaming/Channels/201');
    expect(parseStreamSource(url)).toEqual(dvr);
    expect(buildStreamUrl({ ...dvr, quality: 'sub', channel: 3 })).toMatch(/\/Channels\/302$/);
  });

  it('builds and reads the OBS (MediaMTX) address', () => {
    expect(buildStreamUrl({ kind: 'obs', key: 'live' })).toBe('rtsp://127.0.0.1:8554/live');
    expect(parseStreamSource('rtsp://127.0.0.1:8554/bay2')).toEqual({ kind: 'obs', key: 'bay2' });
  });

  it('treats empty and unknown addresses as no source', () => {
    expect(parseStreamSource('')).toEqual({ kind: 'none' });
    expect(parseStreamSource('http://192.168.1.5:8080/video')).toEqual({ kind: 'none' });
  });

  it('never sends the password to a browser, and keeps the saved one when the mask comes back', () => {
    const stored = buildStreamUrl(dvr);
    const masked = maskStreamUrl(stored);
    expect(masked).not.toContain('p%40ss');
    expect(parseStreamSource(masked)).toMatchObject({ kind: 'dvr', password: PASSWORD_MASK });
    expect(unmaskStreamUrl(masked, stored)).toBe(stored);
    // Another channel on the same DVR keeps the password too.
    expect(unmaskStreamUrl(buildStreamUrl({ ...dvr, password: PASSWORD_MASK, channel: 3 }), stored)).toBe(buildStreamUrl({ ...dvr, channel: 3 }));
    // A different DVR does not get it.
    expect(parseStreamSource(unmaskStreamUrl(buildStreamUrl({ ...dvr, host: '10.0.0.9', password: PASSWORD_MASK }), stored))).toMatchObject({ password: '' });
  });

  it('says what is missing before saving', () => {
    expect(sourceProblem({ ...dvr, host: '' })).toMatch(/IP address/);
    expect(sourceProblem({ ...dvr, password: '' })).toMatch(/password/);
    expect(sourceProblem(dvr)).toBeNull();
    expect(sourceProblem({ kind: 'obs', key: 'bay 2' })).toMatch(/stream key/);
  });
});
