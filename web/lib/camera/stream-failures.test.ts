import { describe, expect, it } from 'vitest';
import { failureText, STREAM_FAILURES } from './stream-failures';
import type { StreamSource } from './stream';

const recorder: StreamSource = { kind: 'dvr', brand: 'hikvision', host: '192.168.1.64', port: 554, user: 'admin', password: 'x', channel: 3, quality: 'main' };

describe('failureText', () => {
  it('names the device and what to try', () => {
    expect(failureText('auth', recorder)).toMatch(/user name or password is wrong/);
    expect(failureText('unreachable', recorder)).toMatch(/Nothing answered at 192\.168\.1\.64/);
    expect(failureText('not_found', recorder)).toMatch(/no picture at camera 3.*Dahua/);
    expect(failureText('not_found', { kind: 'url', url: 'rtsp://cam.local/x' })).toMatch(/cam\.local.*path/);
  });

  it('talks about OBS and MediaMTX for an OBS source', () => {
    expect(failureText('not_found', { kind: 'obs', key: 'live' })).toMatch(/Start Streaming/);
    expect(failureText('refused', { kind: 'obs', key: 'live' })).toMatch(/MediaMTX is not running/);
  });

  it('has words for every reason', () => {
    for (const r of STREAM_FAILURES) expect(failureText(r, recorder).length).toBeGreaterThan(20);
  });
});
