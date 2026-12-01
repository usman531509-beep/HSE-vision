/* The "Rules" step of the pipeline: turns person tracks, gear verdicts, SOP findings and the camera's set-up into events.
   Runs on the server (lib/server/camera-db.ts) after analysis and whenever a camera, area or gear rule changes. */
import { EVENT, GEAR_LABEL, ZONE_KIND } from './labels';
import { boxOf, footPoint, insidePolygon } from './geometry';
import type { Camera, EntryEvent, GearSighting, Point, RawEvent, Video, Zone, ZoneKind } from './types';

/** FR-B2: the event a person walking into an area of each kind raises. Kinds left out (decant bay, pump island) are
    places people belong, so they raise nothing themselves; they only add context to events inside them. */
export const ENTRY_EVENT: Partial<Record<ZoneKind, EntryEvent>> = {
  restricted: 'restricted_zone_entry', tank_area: 'tank_area_entry', generator: 'generator_entry',
};

interface Run { start: number; confs: number[]; lastSeen: number }

/** Stretches where a track's feet are inside the zone for at least `minSamples` samples.
    Gaps up to `minSamples` long are bridged, so feet jittering on the edge count as one entry, not several. */
function zoneRuns(video: Video, zone: Zone, minSamples: number): Map<number, Run[]> {
  const out = new Map<number, Run[]>();
  const open = new Map<number, Run>();
  const close = (id: number) => {
    const run = open.get(id);
    open.delete(id);
    if (!run || run.confs.length < minSamples) return;
    out.set(id, [...(out.get(id) ?? []), run]);
  };
  (video.tracks?.frames ?? []).forEach(([t, boxes], i) => {
    for (const b of boxes) {
      if (!insidePolygon(footPoint(b), zone.points)) continue;
      const run = open.get(b[0]) ?? { start: t, confs: [], lastSeen: i };
      run.confs.push(b[5]);
      run.lastSeen = i;
      open.set(b[0], run);
    }
    for (const [id, run] of [...open]) if (i - run.lastSeen > minSamples) close(id);
  });
  for (const id of [...open.keys()]) close(id);
  return out;
}

/** First time a track has been visible for `minSamples` samples in a row. */
function confirmedAt(video: Video, trackId: number, minSamples: number): number | undefined {
  let streak = 0;
  for (const [t, boxes] of video.tracks?.frames ?? []) {
    streak = boxes.some((b) => b[0] === trackId) ? streak + 1 : 0;
    if (streak >= minSamples) return t;
  }
  return undefined;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The gear verdicts of one video, tagged with its id. */
export const sightingsOf = (video: Video): GearSighting[] => (video.gear?.sightings ?? []).map((s) => ({ ...s, videoId: video.id }));

export function buildEvents(video: Video, camera: Camera, zones: Zone[]): RawEvent[] {
  if (!video.tracks) return [];
  const minSamples = Math.max(1, Math.round((camera.confirmFrames / video.fps) * video.tracks.fps));
  const frameOf = (t: number) => Math.round(t * video.fps);
  const events: RawEvent[] = [];

  const camZones = zones.filter((z) => z.cameraId === camera.id && z.points.length >= 3);
  for (const zone of camZones) {
    const type = ENTRY_EVENT[zone.kind];
    if (!type) continue;
    for (const [trackId, runs] of zoneRuns(video, zone, minSamples)) {
      runs.forEach((run, n) => {
        // Every entry kind keeps the ":zone:<zone id>:" id, which deleting an area relies on to drop its reviews.
        const id = `${video.id}:zone:${zone.id}:${trackId}:${n}`;
        events.push({
          id, cameraId: camera.id, videoId: video.id, type,
          description: `person-${trackId} entered ${zone.name}`,
          t: run.start, frame: frameOf(run.start), confidence: round2(avg(run.confs)), trackId, zoneId: zone.id,
        });
      });
    }
  }

  for (const s of sightingsOf(video).filter((g) => !g.seen && camera.requiredGear.includes(g.gear))) {
    const t = confirmedAt(video, s.trackId, minSamples);
    if (t === undefined) continue;
    const id = `${video.id}:gear:${s.gear}:${s.trackId}`;
    events.push({
      id, cameraId: camera.id, videoId: video.id, type: 'possible_missing_ppe',
      description: `${GEAR_LABEL[s.gear]} not seen on person-${s.trackId}`,
      t, frame: frameOf(t), confidence: s.confidence, trackId: s.trackId, gear: s.gear,
    });
  }

  // SOP findings were confirmed by the vision service (it keeps state across live clips); each becomes one event.
  const seen = new Map<string, number>();
  for (const f of video.sop?.events ?? []) {
    const n = seen.get(f.type) ?? 0;
    seen.set(f.type, n + 1);
    events.push({
      id: `${video.id}:sop:${f.type}:${n}`, cameraId: camera.id, videoId: video.id, type: f.type,
      description: f.since_s >= 1 ? `${EVENT[f.type].label}, for ${Math.round(f.since_s)} s` : EVENT[f.type].label,
      t: f.t, frame: frameOf(f.t), confidence: f.confidence, trackId: 0, box: f.box,
    });
  }

  const context = camZones.filter((z) => !ENTRY_EVENT[z.kind]);
  return events.map((e) => withContext(e, video, context)).sort((a, b) => a.t - b.t);
}

/** Where on the floor an event happened: the bottom centre of its SOP box, or the feet of its tracked person. */
function whereOf(e: RawEvent, video: Video): Point | undefined {
  if (e.box) return { x: e.box[0] + e.box[2] / 2, y: e.box[1] + e.box[3] };
  const b = video.tracks ? boxOf(video.tracks, e.trackId, e.t) : undefined;
  return b ? footPoint(b) : undefined;
}

/** Names the context areas (decant bay, pump island) an event happened in, so a reviewer judging, say, a missing vest
    knows it was in the unloading bay while the tanker was there. */
function withContext(e: RawEvent, video: Video, contextZones: Zone[]): RawEvent {
  const at = whereOf(e, video);
  const inside = at ? contextZones.filter((z) => insidePolygon(at, z.points)) : [];
  if (!inside.length) return e;
  return { ...e, description: `${e.description}, inside ${inside.map((z) => `${z.name} (${ZONE_KIND[z.kind].label.toLowerCase()})`).join(' and ')}` };
}
