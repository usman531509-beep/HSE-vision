import { describe, expect, it } from 'vitest';
import { parsePeople } from './people';

const url = (f: string) => `/crop/${f}`;

describe('parsePeople', () => {
  it('keeps well-formed links and turns crop files into URLs', () => {
    expect(parsePeople([{
      track: 3, person: 'ab12cd-7', label: 7,
      views: [{ camera: 'CAM 02', at: '2026-12-10T10:02:11+00:00', file: 'person-3-0.jpg' }],
    }], url)).toEqual([{ track: 3, person: 'ab12cd-7', label: 7, views: [{ cameraId: 'CAM 02', at: '2026-12-10T10:02:11+00:00', src: '/crop/person-3-0.jpg' }] }]);
  });

  it('drops crop names that could leave the clip folder, and malformed entries', () => {
    const [p] = parsePeople([
      { track: 1, person: 'x-1', label: 1, views: [{ camera: 'CAM 02', at: '2026-12-10T10:00:00Z', file: '../video.mp4' }, { camera: 'CAM 03', at: 'soon', file: 'person-1-0.jpg' }] },
      { track: 'one', person: 'x-2', label: 2 }, null,
    ], url);
    expect(p.views).toEqual([]);
    expect(parsePeople(undefined, url)).toEqual([]);
  });
});
