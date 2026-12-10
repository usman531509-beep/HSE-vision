/* Petrol-station pack rules: SOP findings become events, and events say which decant bay or pump island they
   happened in. Run by the core rules step (lib/camera/rules.ts) through the pack registry. Pure. */
import { boxOf, centrePoint, footPoint, insidePolygon, type NumberedBox } from '../camera/geometry';
import type { RuleContext } from '../camera/pack';
import { insideRuns, runConfidence, samplesFor } from '../camera/runs';
import type { Box, ObjectBox, Point, RawEvent, Video, Zone } from '../camera/types';
import { STATION_EVENTS, STATION_ZONE_KINDS } from './labels';

/** Every event the station pack raises from a video: SOP findings and bottles at pump islands. */
export const stationEvents = (video: Video, ctx: RuleContext): RawEvent[] => [...sopEvents(video, ctx), ...bottleEvents(video, ctx)];

/** SOP findings were confirmed by the vision service (it keeps state across live clips); each becomes one event.
    Ids number repeats of one rule per video, so stored reviews keep matching when the rules run again. */
export function sopEvents(video: Video, { camera, frameOf }: RuleContext): RawEvent[] {
  const seen = new Map<string, number>();
  return (video.sop?.events ?? []).map((f) => {
    const n = seen.get(f.type) ?? 0;
    seen.set(f.type, n + 1);
    const { label } = STATION_EVENTS[f.type];
    return {
      id: `${video.id}:sop:${f.type}:${n}`, cameraId: camera.id, videoId: video.id, type: f.type,
      description: f.since_s >= 1 ? `${label}, for ${Math.round(f.since_s)} s` : label,
      t: f.t, frame: frameOf(f.t), confidence: f.confidence, trackId: 0, box: f.box,
    };
  });
}

/** A bottle held at a pump island for the camera's confirm time: possibly fuel sold into a loose container.
    A held bottle is above the floor the area is drawn on, so its centre counts as well as its bottom. Ids keep the
    ":zone:<zone id>:" form, so deleting the area drops its reviews. */
export function bottleEvents(video: Video, { camera, zones, frameOf }: RuleContext): RawEvent[] {
  const islands = zones.filter((z) => z.kind === 'pump_island');
  if (!video.objects || !islands.length) return [];
  const bottles: [number, ObjectBox[]][] = video.objects.frames.map(([t, boxes]) => [t, boxes.filter((b) => b[6] === 'bottle')]);
  const minSamples = samplesFor(camera.confirmFrames, video.fps, video.objects.fps);
  return islands.flatMap((zone) => {
    const inside = (b: NumberedBox) => insidePolygon(footPoint(b), zone.points) || insidePolygon(centrePoint(b), zone.points);
    return [...insideRuns(bottles, inside, minSamples)].flatMap(([num, runs]) => runs.map((run, n): RawEvent => ({
      id: `${video.id}:zone:${zone.id}:bottle-${num}:${n}`, cameraId: camera.id, videoId: video.id, type: 'bottle_at_pump',
      description: `bottle-${num} seen at ${zone.name}`,
      t: run.start, frame: frameOf(run.start), confidence: runConfidence(run), trackId: 0, zoneId: zone.id,
      box: run.first.slice(1, 5) as Box,
    })));
  });
}

/** Where on the floor an event happened: the bottom centre of its SOP box, or the feet of its tracked person. */
function whereOf(e: RawEvent, video: Video): Point | undefined {
  if (e.box) return { x: e.box[0] + e.box[2] / 2, y: e.box[1] + e.box[3] };
  const b = video.tracks ? boxOf(video.tracks, e.trackId, e.t) : undefined;
  return b ? footPoint(b) : undefined;
}

type ContextZone = Zone & { kind: 'decant' | 'pump_island' };
const isContext = (z: Zone): z is ContextZone => z.kind === 'decant' || z.kind === 'pump_island';

/** Names the context areas (decant bay, pump island) an event happened in, so a reviewer judging, say, a missing vest
    knows it was in the unloading bay while the tanker was there. */
export function zoneContext(e: RawEvent, video: Video, zones: Zone[]): string | undefined {
  // The area an event was raised for is already in its description.
  const context = zones.filter(isContext).filter((z) => z.id !== e.zoneId);
  const at = context.length ? whereOf(e, video) : undefined;
  const inside = at ? context.filter((z) => insidePolygon(at, z.points)) : [];
  if (!inside.length) return undefined;
  return `inside ${inside.map((z) => `${z.name} (${STATION_ZONE_KINDS[z.kind].label.toLowerCase()})`).join(' and ')}`;
}
