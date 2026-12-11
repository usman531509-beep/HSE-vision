/* Camera module data shapes. They follow HSE_Camera_Module_Docs/04_API_AND_DATA_STRUCTURE.md,
   so the demo source can later be swapped for the FastAPI responses without touching the screens. */
import type { PackEventType, PackLive, PackVideo, PackZoneKind } from './packs';
import type { Severity } from './triage';

export type Gear = 'helmet' | 'vest' | 'gloves' | 'hairnet' | 'mask';
/** Objects tracked beside people, from the same COCO detector pass (FR-B1). Vehicles raise walkway events (rules.ts);
    packs may use the rest. Keep in step with OBJECTS in vision-service/pipeline.py. */
export type TrackedObject = 'car' | 'motorcycle' | 'bottle';
/** What a drawn area is (FR-B2). The core knows `restricted` (anyone walking in is an event) and `walkway` (a vehicle
    driving in is an event); packs add more (packs.ts). How each kind is labelled and what it raises is in labels.ts
    (zoneKindDef). */
export type CoreZoneKind = 'restricted' | 'walkway';
export type ZoneKind = CoreZoneKind | PackZoneKind;
/** Event types the core rules raise; packs add theirs (packs.ts). Labels and severities are in labels.ts (eventDef).
    Append only: the order sets training class ids (training.ts). */
export type CoreEventType = 'restricted_zone_entry' | 'possible_missing_ppe' | 'vehicle_in_walkway';
export type EventType = CoreEventType | PackEventType;
/** How much a camera's site raises or lowers its events' priority (FR-C3); factors in triage.ts. */
export type SiteRisk = 'low' | 'normal' | 'high';
/** A reviewer's decision (FR-D3). confirmed = Accepted, false_alarm = Rejected (with a reason), merged = a duplicate
    of another event, escalated = handed up. Stored values; labels are in labels.ts. */
export type Review = 'needs_review' | 'confirmed' | 'false_alarm' | 'escalated' | 'merged';

/** What the server keeps per decided event, beside the event itself (rules can re-run without losing it). */
export interface ReviewRecord {
  review: Review;
  /** Why it was rejected (REJECT_REASONS). */
  reason?: string;
  /** The rule a reviewer says it really is (Reclassify); shown instead of the detected type. */
  reclass?: EventType;
  /** The event this one duplicates (Merge). */
  mergedInto?: string;
  /** When the decision was made (ISO); stops the response timer. */
  decidedAt?: string;
}
/** FR-C4: a use case is `live` (default; its events are timed and can become incidents) or in `shadow` mode (events are
    recorded and reviewed, so the rule's precision can be measured, but nobody is alerted and nothing is counted). */
export type RuleMode = 'live' | 'shadow';

/** An HSE incident, filed when a reviewer accepts or escalates a live event (FR-D6). */
export type IncidentStatus = 'open' | 'investigating' | 'closed';
export interface Incident {
  id: number;
  /** The camera event it was filed from; one incident per event. */
  eventId: string;
  videoId: string;
  cameraId: string;
  area: string;
  type: EventType;
  severity: Severity;
  title: string;
  description: string;
  status: IncidentStatus;
  /** When the event happened (ISO). */
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
  /** Set when the decision was undone after someone had started on the incident, so it was kept (ISO). */
  decisionUndoneAt?: string;
}
export type Processing = 'uploaded' | 'processing' | 'completed' | 'failed';

/** A point in video pixels (the frame is FRAME.w × FRAME.h). */
export interface Point { x: number; y: number }

export interface Camera {
  id: string;
  name: string;
  area: string;
  /** Safety gear that must be visible on everyone this camera sees. */
  requiredGear: Gear[];
  /** Source frames a finding must last before it becomes an event (filters one-frame glitches). */
  confirmFrames: number;
  /** Live stream address (RTSP, from a DVR/NVR channel or OBS; see stream.ts); empty when not connected. Masked in browsers. */
  streamUrl: string;
  /** Risk of the site this camera watches; scales its events' triage priority (FR-C3). */
  siteRisk: SiteRisk;
  /** Frames a second the models check on the live stream (CHECK_FPS range, FR-A2). */
  checkFps: number;
  /** Live analysis switched on. Off keeps the stream address and login, but the vision service stops watching. */
  liveOn: boolean;
}

export interface Zone { id: string; cameraId: string; name: string; kind: ZoneKind; points: Point[] }

/** A box in video pixels: x, y, w, h. */
export type Box = [number, number, number, number];

/** [trackId, x, y, w, h, confidence] in video pixels. */
export type TrackBox = [number, number, number, number, number, number];
/** Person detections, sampled every few frames: [seconds, boxes]. */
export interface Tracks { fps: number; w: number; h: number; frames: [number, TrackBox[]][] }
/** [objectNumber, x, y, w, h, confidence, class] in video pixels; numbers count across all classes. */
export type ObjectBox = [number, number, number, number, number, number, TrackedObject];
/** Tracked objects, sampled like Tracks: [seconds, boxes]. `classes`: what the detector looked for. */
export interface ObjectTracks { fps: number; w: number; h: number; classes: TrackedObject[]; frames: [number, ObjectBox[]][] }

/** A video and its analysis; packs add their own result fields (PackVideo). */
export type Video = VideoFields & PackVideo;
interface VideoFields {
  id: string;
  cameraId: string;
  fileName: string;
  src: string;
  poster?: string;
  /** Contact sheet of frames every SPRITE.step seconds, for evidence thumbnails. */
  sprite?: string;
  recordedAt: string;
  /** When the footage started (ISO), for event times and response timers. Uploads: when uploaded (real time unknown). */
  startedAt?: string;
  durationS: number;
  fps: number;
  status: Processing;
  /** Pipeline steps finished so far, while processing. */
  progress?: number;
  /** How far into its current step (0–100) the vision service is, while processing. Read live from the service by the
      status route, never stored. */
  stepPercent?: number;
  /** Why processing failed, shown to the user. */
  error?: string;
  /** Present once analysis has run and found people. */
  tracks?: Tracks;
  /** Cars, motorcycles and bottles; absent for videos analysed before objects were tracked. */
  objects?: ObjectTracks;
  /** Safety-gear results; absent for videos analysed before gear checks existed. */
  gear?: GearCheck;
  /** Live clips only: its people whom other cameras of the same area saw too (doc 08). */
  people?: PersonLink[];
  credit?: string;
}

/** One person of a live clip whom the area's other cameras recognised (vision-service/areas.py). */
export interface PersonLink {
  /** Person number in this clip (the trackId of its boxes and events). */
  track: number;
  /** The area person, the same on every camera of the area while the vision service runs. */
  person: string;
  /** The area person's number. */
  label: number;
  /** How this person looked on the area's other cameras. */
  views: PersonView[];
}
export interface PersonView { cameraId: string; /** When that crop was taken (ISO). */ at: string; src: string }

/** The safety-gear model's verdict for one tracked person and one gear item. */
export interface GearSighting { videoId: string; trackId: number; gear: Gear; seen: boolean; confidence: number }

/** Which gear the analysis could check in a video, and what it decided per person.
    A person missing from `sightings` for a checked item was not seen clearly enough to say. */
export interface GearCheck { checked: Gear[]; sightings: Omit<GearSighting, 'videoId'>[] }

export interface CameraEvent {
  id: string;
  cameraId: string;
  videoId: string;
  type: EventType;
  description: string;
  /** Seconds into the video where the finding was confirmed. */
  t: number;
  frame: number;
  confidence: number;
  trackId: number;
  zoneId?: string;
  gear?: Gear;
  /** Box to highlight on the evidence frame when the event is not about a tracked person (pack findings). */
  box?: Box;
  /** How many times this happened within the merge window, this one included (FR-C2; see merge.ts). */
  repeats: number;
  review: Review;
  /** What the rules detected, when a reviewer reclassified it (then `type` is the reviewer's). */
  detectedType?: EventType;
  reason?: string;
  mergedInto?: string;
  decidedAt?: string;
  /** Its rule (the detected type) is in shadow mode (FR-C4): no timer, no incident, not in totals. */
  shadow?: boolean;
}

/** An event as the server stores it; the review decision is kept separately so re-running the rules keeps it. */
export type DetectedEvent = Omit<CameraEvent, 'review' | 'detectedType' | 'reason' | 'mergedInto' | 'decidedAt' | 'shadow'>;
/** An event straight from the rules, before repeats are merged. */
export type RawEvent = Omit<DetectedEvent, 'repeats'>;

/** What the Live view shows about one camera. `off` means the vision service is not analysing it. Packs add their
    own fields (PackLive). */
export type LiveStatus = LiveFields & PackLive;
interface LiveFields {
  state: 'off' | 'connecting' | 'live' | 'error' | 'stopped';
  error: string | null;
  /** People in view right now. */
  people: number;
  /** Cars, motorcycles and bottles in view right now. */
  objects: Partial<Record<TrackedObject, number>>;
  /** The check rate the camera is set to (frames a second). */
  checkFps: number;
  /** Frames actually analysed per second over the last clip. */
  fps: number;
  clipsSent: number;
  lastClipAt: string | null;
  /** Clips the vision service is holding because it could not reach this app; sent when it can (FR-B5). */
  clipsWaiting: number;
  /** Start of the outage going on now (ISO), or null when the camera is sending (FR-A3). */
  downSince: string | null;
  /** Ended outages in the last 24 hours. */
  outagesLastDay: number;
  /** What the gear model has decided so far about each person in view (numbers as on the live picture). */
  gear: LiveGear[];
}

/** `name`: as on the live picture: the area's name (P3, the same on every camera of the area) or "person 12". */
export interface LiveGear { person: number; name: string; worn: Gear[]; missing: Gear[] }

/** A camera, DVR or NVR that answered the ONVIF discovery probe (FR-A1). */
export interface DiscoveredCamera {
  ip: string;
  /** Its ONVIF service addresses. */
  xaddrs: string[];
  name: string | null;
  hardware: string | null;
}

/** A time a camera stopped sending pictures, from the vision service's outage log (FR-A3). */
export interface Outage { start: string; end: string; seconds: number; reason: string }
