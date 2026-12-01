/* FR-D5: reviewers' decisions as YOLO training data. Which decisions become what kind of example, and how a box is
   written as a YOLO label line. Pure; the export route (app/api/camera/training-export) packs the files. */
import { isAccepted } from './decisions';
import { EVENT_TYPES } from './labels';
import type { Box, EventType, ReviewRecord, Video } from './types';

/** YOLO class ids are positions in this list (written to data.yaml): the core's event types, then each pack's in
    use. Append new types at the end of their list, never reorder; switching a pack on or off changes the ids, so every
    export carries its own data.yaml. */
export const TRAINING_CLASSES = EVENT_TYPES;

/** positive: the image with a label for the event's final class. negative: the image with an empty label file,
    a hard negative the model got wrong. */
export type TrainingUse = 'positive' | 'negative';

/** Rejections that say the picture holds no such violation, so the frame is a useful hard negative. "Picture too
    poor to tell" and "Other" say nothing certain about the frame and are left out. */
const NEGATIVE_REASONS: readonly string[] = ['Wrong object detected', 'Not a violation'];

/** What a decision exports as, or null when it is not training data (undecided, merged duplicate, unclear rejection). */
export function trainingUse(rec: Pick<ReviewRecord, 'review' | 'reason'>): TrainingUse | null {
  if (isAccepted(rec.review)) return 'positive';
  if (rec.review === 'false_alarm' && NEGATIVE_REASONS.includes(rec.reason ?? '')) return 'negative';
  return null;
}

/** Which decisions an export asks for. */
export type TrainingFilter = 'all' | TrainingUse;
export const TRAINING_FILTERS: [TrainingFilter, string][] = [['all', 'Accepted and rejected'], ['positive', 'Accepted only'], ['negative', 'Rejected only']];

/** A YOLO label line: class id and the box centre and size, each a fraction of the image (0 to 1). The box is clipped
    to the image first; null when nothing of it is inside, or the type is not a class now (its pack is switched off). */
export function yoloLine(type: EventType, box: Box, imageW: number, imageH: number): string | null {
  const id = TRAINING_CLASSES.indexOf(type);
  const [x, y, w, h] = box;
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(imageW, x + w), y1 = Math.min(imageH, y + h);
  if (id < 0 || x1 <= x0 || y1 <= y0 || imageW <= 0 || imageH <= 0) return null;
  const f = (n: number) => n.toFixed(6);
  return [id, f((x0 + x1) / 2 / imageW), f((y0 + y1) / 2 / imageH), f((x1 - x0) / imageW), f((y1 - y0) / imageH)].join(' ');
}

/** data.yaml for Ultralytics: the class names by id. Paths are relative to the unpacked folder. */
export const dataYaml = () =>
  `# Visual HSE reviewed camera events (FR-D5). Images without labels are hard negatives.\npath: .\ntrain: images\nval: images\nnames:\n${
    TRAINING_CLASSES.map((t, i) => `  ${i}: ${t}`).join('\n')}\n`;

/** Where a video came from, for the manifest. */
export const videoSource = (v: Pick<Video, 'id' | 'src'>): 'live' | 'upload' | 'sample' =>
  v.id.startsWith('live-') ? 'live' : v.src.startsWith('/camera/') ? 'sample' : 'upload';

/** One CSV cell, quoted when it holds a comma, quote or line break. */
export const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csvRow = (cells: (string | number)[]) => cells.map(csvCell).join(',') + '\n';
