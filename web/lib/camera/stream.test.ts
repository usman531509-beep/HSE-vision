import { describe, expect, it } from 'vitest';
import { buildStreamUrl, maskStreamUrl, parseStreamSource, PASSWORD_MASK, sourceProblem, streamHost, unmaskStreamUrl, type StreamSource } from './stream';

const dvr: StreamSource = { kind: 'dvr', brand: 'hikvision', host: '192.168.18.10', port: 554, user: 'admin', password: 'p@ss:w/rd', channel: 2, quality: 'main' };

describe('camera stream sources', () => {
  it('builds a Hikvision channel address, escaping the password, and reads it back', () => {
    const url = buildStreamUrl(dvr);
    expect(url).toBe('rtsp://admin:p%40ss%3Aw%2Frd@192.168.18.10:554/Streaming/Channels/201');
    expect(parseStreamSource(url)).toEqual(dvr);
    expect(buildStreamUrl({ ...dvr, quality: 'sub', channel: 3 })).toMatch(/\/Channels\/302$/);
  });

  it('builds and reads a Dahua channel address', () => {
    const dahua: StreamSource = { ...dvr, brand: 'dahua', password: 'secret', channel: 4, quality: 'sub' };
    const url = buildStreamUrl(dahua);
    expect(url).toBe('rtsp://admin:secret@192.168.18.10:554/cam/realmonitor?channel=4&subtype=1');
    expect(parseStreamSource(url)).toEqual(dahua);
  });

  it('builds and reads the OBS (MediaMTX) address', () => {
    expect(buildStreamUrl({ kind: 'obs', key: 'live' })).toBe('rtsp://127.0.0.1:8554/live');
    expect(parseStreamSource('rtsp://127.0.0.1:8554/bay2')).toEqual({ kind: 'obs', key: 'bay2' });
  });

  it('reads any other address as a typed one', () => {
    expect(parseStreamSource('')).toEqual({ kind: 'none' });
    const typed = 'rtsp://user:pw@10.0.0.7:8554/h264_stream';
    expect(parseStreamSource(typed)).toEqual({ kind: 'url', url: typed });
    expect(streamHost({ kind: 'url', url: typed })).toBe('10.0.0.7');
    expect(streamHost({ kind: 'url', url: 'rtsp://cam.local/live' })).toBe('cam.local');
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

  it('masks typed addresses too, even with an @ in the password', () => {
    const stored = 'rtsp://admin:a@b@10.0.0.7:554/live';
    const masked = maskStreamUrl(stored);
    expect(masked).toBe(`rtsp://admin:${PASSWORD_MASK}@10.0.0.7:554/live`);
    expect(unmaskStreamUrl(masked, stored)).toBe(stored);
    expect(maskStreamUrl('rtsp://10.0.0.7/live')).toBe('rtsp://10.0.0.7/live');
  });

  it('says what is missing before saving', () => {
    expect(sourceProblem({ ...dvr, host: '' })).toMatch(/IP address/);
    expect(sourceProblem({ ...dvr, password: '' })).toMatch(/password/);
    expect(sourceProblem(dvr)).toBeNull();
    expect(sourceProblem({ kind: 'obs', key: 'bay 2' })).toMatch(/stream key/);
    expect(sourceProblem({ kind: 'url', url: 'http://10.0.0.7/video' })).toMatch(/rtsp:\/\//);
    expect(sourceProblem({ kind: 'url', url: 'rtsp://10.0.0.7/live' })).toBeNull();
  });
});
