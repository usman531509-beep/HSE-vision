/* Camera module data shapes. They follow HSE_Camera_Module_Docs/04_API_AND_DATA_STRUCTURE.md,
   so the demo source can later be swapped for the FastAPI responses without touching the screens. */
import type { Severity } from './triage';

export type Gear = 'helmet' | 'vest' | 'gloves' | 'hairnet' | 'mask';
/** Objects tracked beside people, from the same COCO detector pass (FR-B1). No rule uses them yet.
    Keep in step with OBJECTS in vision-service/pipeline.py. */
export type TrackedObject = 'car' | 'motorcycle' | 'bottle';
/** Petrol-station SOP rules the vision service checks; a broken rule becomes an event of that type.
    Keep in step with RULES in vision-service/sop.py. */
export type SopRule = 'tanker_moved' | 'no_extinguisher' | 'no_attendant' | 'no_cones' | 'no_vest' | 'fire_smoke' | 'smoking' | 'spill';
/** What a drawn area is (FR-B2). restricted, tank_area and generator raise an event when a person walks in;
    decant (the tanker unloading bay) and pump_island only add context to events inside them. Labels in labels.ts. */
export type ZoneKind = 'restricted' | 'decant' | 'pump_island' | 'tank_area' | 'generator';
/** Event types raised by a person entering an area of a kind that forbids it (ENTRY_EVENT in rules.ts). */
export type EntryEvent = 'restricted_zone_entry' | 'tank_area_entry' | 'generator_entry';
export type EventType = EntryEvent | 'possible_missing_ppe' | SopRule;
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

export interface Video {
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
  /** Why processing failed, shown to the user. */
  error?: string;
  /** Present once analysis has run and found people. */
  tracks?: Tracks;
  /** Cars, motorcycles and bottles; absent for videos analysed before objects were tracked. */
  objects?: ObjectTracks;
  /** Safety-gear results; absent for videos analysed before gear checks existed. */
  gear?: GearCheck;
  /** Petrol-station SOP results; absent for videos analysed before SOP checks existed. */
  sop?: SopCheck;
  credit?: string;
}

/** The safety-gear model's verdict for one tracked person and one gear item. */
export interface GearSighting { videoId: string; trackId: number; gear: Gear; seen: boolean; confidence: number }

/** Which gear the analysis could check in a video, and what it decided per person.
    A person missing from `sightings` for a checked item was not seen clearly enough to say. */
export interface GearCheck { checked: Gear[]; sightings: Omit<GearSighting, 'videoId'>[] }

/** A broken SOP rule the vision service confirmed (it lasted the rule's minimum time). */
export interface SopFinding {
  type: SopRule;
  /** Seconds into the video where it was confirmed. */
  t: number;
  confidence: number;
  /** How long the rule had been broken when it was confirmed, in seconds. */
  since_s: number;
  /** What the finding is about: the fire, the smoker, the spill, or the tanker something is missing from. */
  box: Box;
}

/** Which SOP rules the analysis could check (their models were installed), and what it found. */
export interface SopCheck { checked: SopRule[]; events: SopFinding[] }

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
  /** Box to highlight on the evidence frame when the event is not about a tracked person (SOP events). */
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

/** What the Live view shows about one camera. `off` means the vision service is not analysing it. */
export interface LiveStatus {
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
  /** The last station SOP check; null when the SOP models are not installed or no check has run yet. */
  sop: LiveSop | null;
}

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

/** One class the SOP models found on the last live check (vision-service/sop.py class names). */
export interface LiveDetection { name: string; conf: number }

/** A rule's state on the last live check. `idle`: a tanker rule waiting for a parked tanker.
    `broken`: failing for `sinceS` seconds and `samples` checks; it becomes an event at `needS` and `needSamples`. */
export type LiveRule =
  | { type: SopRule; state: 'ok' | 'idle' }
  | { type: SopRule; state: 'broken'; sinceS: number; needS: number; samples: number; needSamples: number; raised: boolean };

export interface LiveSop { unloading: boolean; detections: LiveDetection[]; rules: LiveRule[] }
