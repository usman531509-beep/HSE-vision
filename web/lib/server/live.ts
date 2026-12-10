/* Live cameras: starts and stops analysis of a camera's stream on the vision service, reports its status, and
   imports the clips the service sends back. Server-only. */
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { SPRITE } from '../camera/constants';
import { parseLiveGear } from '../camera/live-gear';
import { parsePeople } from '../camera/people';
import { isStreamFailure, type StreamFailure } from '../camera/stream-failures';
import type { Camera, GearCheck, LiveStatus, ObjectTracks, Outage, Tracks } from '../camera/types';
import { assetUrl, cropUrl, uploadDir } from './analysis';
import { countEvents, deleteVideo, getVideo, insertVideo, updateVideo, UPLOAD_DIR } from './camera-db';
import { requestEvidence } from './evidence';
import { packLiveStatus, packResults } from './pack-results';
import { appUrl, service, SERVICE_DOWN, SERVICE_URL, serviceError } from './vision';

const OFF: LiveStatus = { state: 'off', error: null, people: 0, objects: {}, checkFps: 0, fps: 0, clipsSent: 0, lastClipAt: null, clipsWaiting: 0, downSince: null, outagesLastDay: 0, gear: [] };

/** Clips the vision service writes are named like this; anything else is refused. */
export const CLIP_ID = /^live-[0-9a-f]{8}$/;
const streamPath = (cameraId: string) => `/streams/${encodeURIComponent(cameraId)}`;

/** Starts (or restarts) live analysis for a camera with a stream address that is switched on, or stops it when the
    address is empty or live analysis is switched off.
    Also called when only the check rate or the area changed: the service then restarts the stream with them (cameras
    of one area recognise the same person, doc 08).
    Returns a message when the service could not be told, so the caller can say why live view is not running. */
export async function syncStream(camera: Camera, origin: string): Promise<string | null> {
  try {
    const res = camera.streamUrl && camera.liveOn
      ? await service(streamPath(camera.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: camera.streamUrl, out_root: UPLOAD_DIR, sprite: SPRITE, check_fps: camera.checkFps, area: camera.area,
          callback_url: `${appUrl(origin)}/api/cameras/${encodeURIComponent(camera.id)}/live`,
        }),
      })
      : await service(streamPath(camera.id), { method: 'DELETE' });
    return res.ok ? null : await serviceError(res, 'The analysis service did not accept this camera.');
  } catch (err) {
    console.error(`[camera] could not update live analysis for ${camera.id}:`, err);
    return SERVICE_DOWN;
  }
}

export type StreamTest =
  | { ok: true; width: number; height: number; /** One picture from the camera, as a data: URL. */ preview: string }
  | { ok: false; reason: StreamFailure }
  | { ok: false; error: string };

/** Connects to an address once and reads one picture, without saving anything. A connection problem comes back as a
    reason code (stream-failures.ts words it); anything else as a message. */
export async function testStream(url: string): Promise<StreamTest> {
  try {
    const res = await service('/streams/test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }), timeoutMs: 30_000,
    });
    if (!res.ok) return { ok: false, error: await serviceError(res, 'The camera could not be reached.') };
    const body = (await res.json()) as { ok: boolean; width?: number; height?: number; preview?: string; reason?: unknown };
    if (body.ok && body.width && body.height && body.preview) {
      return { ok: true, width: body.width, height: body.height, preview: `data:image/jpeg;base64,${body.preview}` };
    }
    return { ok: false, reason: isStreamFailure(body.reason) ? body.reason : 'failed' };
  } catch (err) {
    console.error('[camera] stream test failed:', err);
    return { ok: false, error: SERVICE_DOWN };
  }
}

export async function streamStatus(cameraId: string): Promise<LiveStatus> {
  try {
    const res = await service(streamPath(cameraId));
    if (res.status === 404) return OFF;
    if (!res.ok) return { ...OFF, state: 'error', error: await serviceError(res, 'Could not read the live status.') };
    const s = (await res.json()) as {
      state: LiveStatus['state']; error: string | null; people: number; objects?: LiveStatus['objects'] | null; check_fps?: number;
      fps: number; clips_sent: number; last_clip_at: string | null;
      clips_waiting?: number; down_since?: string | null; outages_last_day?: number; gear?: unknown;
    } & Record<string, unknown>;
    return {
      state: s.state, error: s.error, people: s.people, objects: s.objects ?? {}, checkFps: s.check_fps ?? 0, fps: s.fps, clipsSent: s.clips_sent, lastClipAt: s.last_clip_at,
      clipsWaiting: s.clips_waiting ?? 0, downSince: s.down_since ?? null, outagesLastDay: s.outages_last_day ?? 0, gear: parseLiveGear(s.gear), ...packLiveStatus(s),
    };
  } catch {
    return { ...OFF, state: 'error', error: SERVICE_DOWN };
  }
}

/** A camera's ended outages, newest first (FR-A3). Throws when the vision service cannot be reached. */
export async function streamOutages(cameraId: string): Promise<Outage[]> {
  const res = await service(`${streamPath(cameraId)}/outages`);
  if (!res.ok) throw new Error(await serviceError(res, 'Could not read the connection log.'));
  return (await res.json()) as Outage[];
}

/** The annotated live picture (MJPEG), passed straight through. No timeout: it runs until the viewer leaves. */
export async function liveFeed(cameraId: string, signal: AbortSignal): Promise<Response | null> {
  try {
    const res = await fetch(`${SERVICE_URL}${streamPath(cameraId)}/live.mjpg`, { signal });
    return res.ok && res.body ? res : null;
  } catch {
    return null;
  }
}

/** Packs' result fields (packResults) come beside these. */
type ClipResult = { duration_s: number; fps: number; recorded_at: string; tracks: Tracks; objects?: ObjectTracks; gear: GearCheck } & Record<string, unknown>;

const clipLabel = (iso: string) => {
  const d = new Date(iso);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  return { recordedAt: `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}, ${time} · live`, stamp: time.replaceAll(':', '-') };
};

/** Imports a clip the vision service finished. Only clips that produce events are kept: they are the evidence.
    Reads the result from our own upload folder, so a forged call can only import a clip that is really there.
    Asking again for a clip already imported answers 'kept': the service resends when it never saw our answer
    (FR-B5), and must not then delete a clip we have. */
export async function importClip(cameraId: string, clipId: string): Promise<'kept' | 'dropped' | 'missing'> {
  if (!CLIP_ID.test(clipId)) return 'missing';
  if (getVideo(clipId)) return 'kept';
  const dir = uploadDir(clipId);
  let result: ClipResult;
  try {
    result = JSON.parse(await readFile(path.join(/*turbopackIgnore: true*/ dir, 'result.json'), 'utf8')) as ClipResult;
  } catch {
    return 'missing';
  }
  const { recordedAt, stamp } = clipLabel(result.recorded_at);
  insertVideo({
    id: clipId, cameraId, fileName: `${cameraId.replace(/\s+/g, '').toLowerCase()}_live_${stamp}.mp4`, src: '',
    recordedAt, durationS: result.duration_s, fps: result.fps, status: 'uploaded',
  }, new Date(Date.parse(result.recorded_at) + result.duration_s * 1000).toISOString());
  // Marking it completed runs the rules and stores its events.
  updateVideo(clipId, {
    status: 'completed', durationS: result.duration_s, fps: result.fps, tracks: result.tracks, objects: result.objects, gear: result.gear, ...packResults(result),
    people: parsePeople(result.people, (file) => cropUrl(clipId, file)),
    src: assetUrl(clipId, 'video'), poster: assetUrl(clipId, 'poster'), sprite: assetUrl(clipId, 'sprite'),
  });
  if (countEvents(clipId) > 0) {
    void requestEvidence(clipId);   // clips and key frames for its events (FR-B4)
    return 'kept';
  }
  deleteVideo(clipId);
  await rm(dir, { recursive: true, force: true });
  return 'dropped';
}
