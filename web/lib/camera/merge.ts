/* FR-C2: repeats of the same rule on the same camera within a time window are one event, so a reviewer sees a
   condition once instead of every time it is re-detected. Pure; lib/server/camera-db.ts applies it per camera. */
import type { DetectedEvent, RawEvent } from './types';

/** An event the rules produced, with its real time (epoch ms) and whether it came from a live clip. */
export interface Occurrence { event: RawEvent; at: number; live: boolean }

/** Events of the same kind: same camera, rule, restricted area and gear item. */
const keyOf = (e: RawEvent) => [e.cameraId, e.type, e.zoneId ?? '', e.gear ?? ''].join('|');

/** Keeps the first event of each run of repeats and counts the rest into it. A repeat is the same kind of event
    within `windowS` of that first one, in the same video or in another live clip of the same camera. Uploaded
    videos are only merged within themselves: their real times are unknown, so two uploads are never joined. */
export function mergeRepeats(occurrences: Occurrence[], windowS: number): DetectedEvent[] {
  const kept: DetectedEvent[] = [];
  const open = new Map<string, { event: DetectedEvent; at: number; live: boolean }>();
  for (const o of [...occurrences].sort((a, b) => a.at - b.at)) {
    const key = keyOf(o.event);
    const first = open.get(key);
    const joinable = first && o.at - first.at <= windowS * 1000 && (first.event.videoId === o.event.videoId || (first.live && o.live));
    if (joinable) {
      first.event.repeats += 1;
      continue;
    }
    const event: DetectedEvent = { ...o.event, repeats: 1 };
    kept.push(event);
    open.set(key, { event, at: o.at, live: o.live });
  }
  return kept;
}
