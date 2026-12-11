/* What an upload being analysed is doing now, in plain words, and about how long it has left. Pure, so it is tested
   without a browser; the component keeps the samples (components/views/camera/use-time-left.ts). */
import { PIPELINE } from './constants';
import type { Video } from './types';

/** What each PIPELINE step is doing, for people who do not know the step names. */
const DOING = ['Reading the video', 'Taking out frames', 'Looking for people and safety gear', 'Following each person', 'Checking the rules', 'Making events', 'Ready for review'] as const;

/** A sample of the current step's progress: when it was seen (ms) and its percent. */
export interface ProgressSample { at: number; percent: number }

/** Too little progress gives wild guesses, so wait for this much before estimating. */
const MIN_PERCENT = 3;
const MIN_MS = 10_000;
/** Only the recent rate counts: a step starts slowly while its models load, and the early rate overstates the wait. */
export const RATE_WINDOW_MS = 30_000;

/** Seconds left in the current step, from an earlier and the latest sample of it; null until there is enough to go on. */
export function secondsLeft(first: ProgressSample, latest: ProgressSample): number | null {
  const gained = latest.percent - first.percent;
  const took = latest.at - first.at;
  if (gained < MIN_PERCENT || took < MIN_MS) return null;
  return Math.round(((100 - latest.percent) * took) / gained / 1000);
}

/** "about 6 min left", rounded the way people say it. */
export function leftText(s: number): string {
  if (s < 45) return 'less than a minute left';
  const min = Math.round(s / 60);
  return `about ${min} min left`;
}

/** The line shown while a video is analysed, such as "Looking for people and safety gear · 42% · about 6 min left". */
export function progressText(video: Video, left: number | null): string {
  if (video.status === 'uploaded') return 'Uploading the file…';
  const step = Math.min(video.progress ?? 0, PIPELINE.length - 1);
  const percent = video.stepPercent;
  if (percent === undefined || percent <= 0) return `${DOING[step]}…`;
  return [DOING[step], `${Math.floor(percent)}%`, left === null ? 'working out how long' : leftText(left)].join(' · ');
}
