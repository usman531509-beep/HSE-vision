/* FR-B4: asks the vision service for each event's 10–20 s clip and key frame (boxed, and unmarked), and finds them on disk.
   Server-only. Files live in <upload dir>/<video id>/events/, next to the video they are cut from. */
import path from 'node:path';
import { boxOf } from '../camera/geometry';
import { eventDef } from '../camera/labels';
import type { Box, DetectedEvent, Video } from '../camera/types';
import { getVideo, listEvents, UPLOAD_DIR } from './camera-db';
import { service } from './vision';

/** frame is boxed for people; raw is the same frame unmarked, for training data (FR-D5); note is the local VLM's
    plain description of the key frame (FR-C1), only there when the vision service has one. */
export type EvidenceKind = 'clip' | 'frame' | 'raw' | 'note';
const EXT: Record<EvidenceKind, string> = { clip: 'mp4', frame: 'jpg', raw: 'raw.jpg', note: 'txt' };

/** An event's evidence file name: its id, with anything outside [A-Za-z0-9_-] replaced (ids contain ':' and spaces). */
export const evidenceName = (eventId: string) => eventId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);

export const evidencePath = (videoId: string, eventId: string, kind: EvidenceKind) =>
  path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, videoId, 'events', `${evidenceName(eventId)}.${EXT[kind]}`);

/** What the key frame should box: the pack finding (its box), or the tracked person nearest the event time. */
export function boxFor(e: DetectedEvent, video: Video): Box | null {
  if (e.box) return e.box;
  const b = video.tracks ? boxOf(video.tracks, e.trackId, e.t) : undefined;
  return b ? [Math.round(b[1]), Math.round(b[2]), Math.round(b[3]), Math.round(b[4])] : null;
}

/** Queues evidence for every event of a video. Only logged on failure: the event stands without its clip, and the
    file route asks again the next time someone opens it. Sample videos have no stored file and are skipped. */
export async function requestEvidence(videoId: string): Promise<void> {
  const video = getVideo(videoId);
  const events = listEvents().filter((e) => e.videoId === videoId);
  if (!video || !events.length) return;
  try {
    const res = await service('/evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        video_dir: path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, videoId),
        items: events.map((e) => ({ name: evidenceName(e.id), t: e.t, box: boxFor(e, video), label: eventDef(e.type).label, detail: e.description })),
      }),
    });
    if (!res.ok && res.status !== 400) console.error(`[camera] evidence for ${videoId}: vision service answered ${res.status}`);
  } catch (err) {
    console.error(`[camera] could not ask for evidence for ${videoId}:`, err);
  }
}
