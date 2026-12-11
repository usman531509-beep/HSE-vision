import { describe, expect, it } from 'vitest';
import { leftText, progressText, secondsLeft } from './analysis-progress';
import type { Video } from './types';

const video = (v: Partial<Video>): Video => ({ id: 'v', cameraId: 'CAM 1', fileName: 'a.mp4', src: '', recordedAt: '', durationS: 20, fps: 25, status: 'processing', ...v });

describe('secondsLeft', () => {
  it('waits until there is enough progress to estimate', () => {
    expect(secondsLeft({ at: 0, percent: 10 }, { at: 5_000, percent: 20 })).toBeNull();
    expect(secondsLeft({ at: 0, percent: 10 }, { at: 60_000, percent: 11 })).toBeNull();
  });

  it('carries the rate so far to the end of the step', () => {
    // 10% a minute, 50% to go: five minutes
    expect(secondsLeft({ at: 0, percent: 20 }, { at: 180_000, percent: 50 })).toBe(300);
  });
});

describe('leftText', () => {
  it('rounds to what people say', () => {
    expect(leftText(20)).toBe('less than a minute left');
    expect(leftText(300)).toBe('about 5 min left');
  });
});

describe('progressText', () => {
  it('says what the step is doing in plain words', () => {
    expect(progressText(video({ status: 'uploaded' }), null)).toBe('Uploading the file…');
    expect(progressText(video({ progress: 1 }), null)).toBe('Taking out frames…');
  });

  it('adds the percent and time left once known', () => {
    expect(progressText(video({ progress: 2, stepPercent: 42.6 }), null)).toBe('Looking for people and safety gear · 42% · working out how long');
    expect(progressText(video({ progress: 2, stepPercent: 42.6 }), 360)).toBe('Looking for people and safety gear · 42% · about 6 min left');
  });
});
