/* How long something stays inside an area, from sampled boxes. Shared by the core rules (people and vehicles) and
   packs (for example bottles at a pump), so every "entered an area" finding is confirmed the same way. Pure. */
import type { NumberedBox } from './geometry';

/** One stretch inside: when it began, the box then, and the confidence of every sample in it. */
export interface Run<B extends NumberedBox> { start: number; first: B; confs: number[]; lastSeen: number }

/** Samples a finding must last, from the camera's confirm time in source frames (Camera.confirmFrames). */
export const samplesFor = (confirmFrames: number, videoFps: number, sampleFps: number): number =>
  Math.max(1, Math.round((confirmFrames / videoFps) * sampleFps));

/** Stretches where each numbered box is `inside` for at least `minSamples` samples. Gaps up to `minSamples` long
    are bridged, so a box jittering on the edge counts as one entry, not several. The confidence is box[5]. */
export function insideRuns<B extends NumberedBox>(frames: [number, B[]][], inside: (b: B) => boolean, minSamples: number): Map<number, Run<B>[]> {
  const out = new Map<number, Run<B>[]>();
  const open = new Map<number, Run<B>>();
  const close = (id: number) => {
    const run = open.get(id);
    open.delete(id);
    if (!run || run.confs.length < minSamples) return;
    out.set(id, [...(out.get(id) ?? []), run]);
  };
  frames.forEach(([t, boxes], i) => {
    for (const b of boxes) {
      if (!inside(b)) continue;
      const run = open.get(b[0]) ?? { start: t, first: b, confs: [], lastSeen: i };
      run.confs.push(Number(b[5]));
      run.lastSeen = i;
      open.set(b[0], run);
    }
    for (const [id, run] of [...open]) if (i - run.lastSeen > minSamples) close(id);
  });
  for (const id of [...open.keys()]) close(id);
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** A run's confidence: the mean over its samples, to two places. */
export const runConfidence = (run: Run<NumberedBox>): number => round2(run.confs.reduce((a, b) => a + b, 0) / run.confs.length);
