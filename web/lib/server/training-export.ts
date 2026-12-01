/* FR-D5: packs reviewed events as a YOLO dataset: images/<event>.jpg (the unmarked key frame), labels/<event>.txt,
   data.yaml, manifest.csv, and skipped.csv for decided events that could not be exported yet. Server-only. */
import { readFile } from 'node:fs/promises';
import { csvRow, dataYaml, trainingUse, videoSource, yoloLine, type TrainingFilter } from '../camera/training';
import type { Video } from '../camera/types';
import { getVideo, listEvents, listReviews } from './camera-db';
import { boxFor, evidenceName, evidencePath, requestEvidence } from './evidence';
import { jpegSize } from './jpeg';
import { zip, type ZipEntry } from './zip';

export interface TrainingQuery { use: TrainingFilter; from?: string; to?: string }

export async function buildTrainingExport(q: TrainingQuery): Promise<{ zip: Buffer; exported: number; skipped: number }> {
  const reviews = listReviews();
  const videos = new Map<string, Video | undefined>();
  const videoOf = (id: string) => (videos.has(id) ? videos.get(id) : videos.set(id, getVideo(id)).get(id));
  const files: ZipEntry[] = [];
  let manifest = csvRow(['event_id', 'camera', 'video', 'type', 'detected_type', 'decision', 'reason', 'source', 'example', 'image', 'decided_at']);
  let skipped = csvRow(['event_id', 'camera', 'type', 'decision', 'why']);
  let exported = 0, skippedCount = 0;
  const missingFrames = new Set<string>();

  for (const e of listEvents()) {
    const rec = reviews[e.id];
    const use = rec && trainingUse(rec);
    if (!rec || !use || (q.use !== 'all' && use !== q.use)) continue;
    // Decision dates are ISO, so comparing the day prefix as text is enough.
    const day = (rec.decidedAt ?? '').slice(0, 10);
    if ((q.from && day < q.from) || (q.to && day > q.to)) continue;
    const type = rec.reclass ?? e.type;
    const video = videoOf(e.videoId);
    const skip = (why: string) => { skipped += csvRow([e.id, e.cameraId, type, rec.review, why]); skippedCount++; };
    if (!video) { skip('video deleted'); continue; }

    let image: Buffer;
    try {
      image = await readFile(evidencePath(e.videoId, e.id, 'raw'));
    } catch {
      if (videoSource(video) === 'sample') { skip('sample video has no stored file'); continue; }
      missingFrames.add(e.videoId);
      skip('clean frame not made yet; export again shortly');
      continue;
    }
    const size = jpegSize(image);
    if (!size) { skip('frame unreadable'); continue; }
    let label = '';
    if (use === 'positive') {
      const box = boxFor(e, video);
      const line = box && yoloLine(type, box, size.w, size.h);
      if (!line) { skip('no box for the finding'); continue; }
      label = line + '\n';
    }
    const name = evidenceName(e.id);
    files.push({ name: `images/${name}.jpg`, data: image }, { name: `labels/${name}.txt`, data: Buffer.from(label) });
    manifest += csvRow([e.id, e.cameraId, e.videoId, type, e.type, rec.review, rec.reason ?? '', videoSource(video), use, `images/${name}.jpg`, rec.decidedAt ?? '']);
    exported++;
  }
  // Frames for events decided before clean frames existed: ask now, so the next export has them.
  for (const id of missingFrames) void requestEvidence(id);

  files.push(
    { name: 'data.yaml', data: Buffer.from(dataYaml()) },
    { name: 'manifest.csv', data: Buffer.from(manifest) },
    { name: 'skipped.csv', data: Buffer.from(skipped) },
  );
  return { zip: zip(files), exported, skipped: skippedCount };
}
