/* Browser-side client for the camera API (app/api). Every call throws an Error with a readable message on failure. */
import { call, json } from '../http';
import type { RuleModes } from './rule-modes';
import type { TrainingFilter } from './training';
import type { Camera, DetectedEvent, DiscoveredCamera, EventType, Incident, IncidentStatus, LiveStatus, Outage, Point, ReviewRecord, RuleMode, Video, Zone, ZoneKind } from './types';

export interface CameraData {
  cameras: Camera[]; zones: Zone[]; videos: Video[]; reviews: Record<string, ReviewRecord>;
  /** Use cases in shadow mode (FR-C4); any not listed are live. */
  modes: RuleModes;
  /** Events the server created by running the rules; review decisions are in `reviews`. */
  events: DetectedEvent[];
  /** Online preview: nothing is saved and uploads are off (see lib/server/camera-db.ts). */
  readOnly: boolean;
}

const at = (s: string) => encodeURIComponent(s);

export const cameraApi = {
  load: () => call<CameraData>('/api/camera'),
  events: () => call<DetectedEvent[]>('/api/events'),
  addCamera: () => call<Camera>('/api/cameras', { method: 'POST' }),
  saveCamera: (c: Camera) => call<Camera>(`/api/cameras/${at(c.id)}`, json('PUT', c)),
  addZone: (cameraId: string, name: string, kind: ZoneKind, points: Point[]) => call<Zone>(`/api/cameras/${at(cameraId)}/zones`, json('POST', { name, kind, points })),
  deleteCamera: (id: string) => call<void>(`/api/cameras/${at(id)}`, { method: 'DELETE' }),
  renameZone: (id: string, name: string) => call<Zone>(`/api/zones/${at(id)}`, json('PUT', { name })),
  deleteZone: (id: string) => call<void>(`/api/zones/${at(id)}`, { method: 'DELETE' }),
  deleteVideo: (id: string) => call<void>(`/api/videos/${at(id)}`, { method: 'DELETE' }),
  review: (eventId: string, rec: ReviewRecord) => call<ReviewRecord & { eventId: string }>(`/api/reviews/${at(eventId)}`, json('PUT', rec)),
  upload: (cameraId: string, file: File) => {
    const form = new FormData();
    form.set('cameraId', cameraId);
    form.set('file', file);
    return call<Video>('/api/videos', { method: 'POST', body: form });
  },
  status: (id: string) => call<Video>(`/api/videos/${at(id)}/status`),
  testStream: (url: string, cameraId: string) => call<{ width: number; height: number; preview: string }>('/api/streams/test', json('POST', { url, cameraId })),
  /** ONVIF cameras, DVRs and NVRs on the analysis computer's network (FR-A1); takes about 3 s. */
  discover: () => call<DiscoveredCamera[]>('/api/streams/discover'),
  liveStatus: (cameraId: string) => call<LiveStatus>(`/api/cameras/${at(cameraId)}/live`),
  outages: (cameraId: string) => call<Outage[]>(`/api/cameras/${at(cameraId)}/outages`),
  /** An event's key frame (boxed) or 10–20 s clip (FR-B4), or its AI description (FR-C1). 404 until the vision service has made it. */
  evidenceUrl: (videoId: string, eventId: string, kind: 'frame' | 'clip' | 'note') => `/api/videos/${at(videoId)}/file?kind=event-${kind}&event=${at(eventId)}`,
  /** The local VLM's description of an event's key frame (FR-C1), or null while there is none (or no VLM is set up). */
  eventNote: async (videoId: string, eventId: string): Promise<string | null> => {
    const res = await fetch(cameraApi.evidenceUrl(videoId, eventId, 'note'), { cache: 'no-store' }).catch(() => null);
    return res?.ok ? (await res.text()).trim() || null : null;
  },
  setRuleMode: (type: EventType, mode: RuleMode) => call<{ type: EventType; mode: RuleMode }>(`/api/rules/${at(type)}`, json('PUT', { mode })),
  incidents: () => call<Incident[]>('/api/incidents'),
  setIncidentStatus: (id: number, status: IncidentStatus) => call<Incident>(`/api/incidents/${id}`, json('PATCH', { status })),
  /** The reviewed events as a YOLO dataset zip (FR-D5); empty values leave a filter out. */
  trainingExportUrl: (q: { decision: TrainingFilter; from: string; to: string }) =>
    `/api/camera/training-export?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`,
  /** Address of the live picture, for an <img>. */
  liveFeedUrl: (cameraId: string) => `/api/cameras/${at(cameraId)}/live/feed`,
};
