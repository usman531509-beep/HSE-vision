/* The "Rules" step of the pipeline: turns person tracks, gear verdicts, pack findings and the camera's set-up into events.
   Runs on the server (lib/server/camera-db.ts) after analysis and whenever a camera, area or gear rule changes. */
import { VEHICLES } from './constants';
import { GEAR_LABEL, zoneKindDef } from './labels';
import { footPoint, insidePolygon } from './geometry';
import { PACKS } from './packs';
import { insideRuns, runConfidence, samplesFor } from './runs';
import type { Box, Camera, GearSighting, ObjectBox, RawEvent, Video, Zone } from './types';

/** First time a track has been visible for `minSamples` samples in a row. */
function confirmedAt(video: Video, trackId: number, minSamples: number): number | undefined {
  let streak = 0;
  for (const [t, boxes] of video.tracks?.frames ?? []) {
    streak = boxes.some((b) => b[0] === trackId) ? streak + 1 : 0;
    if (streak >= minSamples) return t;
  }
  return undefined;
}

/** The gear verdicts of one video, tagged with its id. */
export const sightingsOf = (video: Video): GearSighting[] => (video.gear?.sightings ?? []).map((s) => ({ ...s, videoId: video.id }));

/** A video's car and motorcycle boxes, sample by sample; empty for videos analysed before objects were tracked. */
const vehicleFrames = (video: Video): [number, ObjectBox[]][] =>
  (video.objects?.frames ?? []).map(([t, boxes]) => [t, boxes.filter((b) => VEHICLES.includes(b[6]))]);

export function buildEvents(video: Video, camera: Camera, zones: Zone[]): RawEvent[] {
  if (!video.tracks) return [];
  const minSamples = samplesFor(camera.confirmFrames, video.fps, video.tracks.fps);
  const vehicleSamples = video.objects ? samplesFor(camera.confirmFrames, video.fps, video.objects.fps) : 0;
  const frameOf = (t: number) => Math.round(t * video.fps);
  const events: RawEvent[] = [];

  const camZones = zones.filter((z) => z.cameraId === camera.id && z.points.length >= 3);
  for (const zone of camZones) {
    // Every entry event keeps the ":zone:<zone id>:" id, which deleting an area relies on to drop its reviews.
    // FR-B2: only kinds with an entry event raise one; the rest are places people belong.
    const { entry, vehicleEntry } = zoneKindDef(zone.kind);
    const inZone = (b: Parameters<typeof footPoint>[0]) => insidePolygon(footPoint(b), zone.points);
    if (entry) {
      for (const [trackId, runs] of insideRuns(video.tracks.frames, inZone, minSamples)) {
        runs.forEach((run, n) => events.push({
          id: `${video.id}:zone:${zone.id}:${trackId}:${n}`, cameraId: camera.id, videoId: video.id, type: entry,
          description: `person-${trackId} entered ${zone.name}`,
          t: run.start, frame: frameOf(run.start), confidence: runConfidence(run), trackId, zoneId: zone.id,
        }));
      }
    }
    // A vehicle is not a tracked person: trackId 0, and its box marks it on the evidence.
    if (vehicleEntry) {
      for (const [num, runs] of insideRuns(vehicleFrames(video), inZone, vehicleSamples)) {
        runs.forEach((run, n) => events.push({
          id: `${video.id}:zone:${zone.id}:vehicle-${num}:${n}`, cameraId: camera.id, videoId: video.id, type: vehicleEntry,
          description: `${run.first[6]}-${num} entered ${zone.name}`,
          t: run.start, frame: frameOf(run.start), confidence: runConfidence(run), trackId: 0, zoneId: zone.id,
          box: run.first.slice(1, 5) as Box,
        }));
      }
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

  for (const pack of PACKS) events.push(...(pack.eventsFromVideo?.(video, { camera, zones: camZones, frameOf }) ?? []));

  return events.map((e) => withContext(e, video, camZones)).sort((a, b) => a.t - b.t);
}

/** Adds what packs say about where an event happened (for example the unloading bay it was in) to its description. */
function withContext(e: RawEvent, video: Video, zones: Zone[]): RawEvent {
  const context = PACKS.flatMap((p) => p.zoneContext?.(e, video, zones) ?? []);
  return context.length ? { ...e, description: `${e.description}, ${context.join(', ')}` } : e;
}
