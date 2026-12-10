/* The extension points of the camera core. A pack (for example the petrol-station pack in lib/station) adds event
   types, area kinds and the rules that raise them, without the core knowing about it. Packs are joined to the core in
   one place, packs.ts. Types only, so the dependency stays pack → core. */
import type { Tone } from '../data';
import type { Severity } from './triage';
import type { Camera, EventType, LiveStatus, RawEvent, RuleMode, Video, Zone } from './types';

/** How the app shows and ranks one event type. */
export interface EventDef {
  label: string;
  short: string;
  tone: Tone;
  severity: Severity;
  /** The rule the event broke, in words, when it is not an area or gear rule. */
  rule?: string;
  /** Shown under the event detail instead of the default tracking-number note. */
  note?: string;
  /** Events of a group share one filter and one analytics column, named by the group. */
  group?: string;
  /** The mode a new rule starts in (FR-C4); `shadow` for rules whose detector is not yet proven. Default live. */
  defaultMode?: RuleMode;
}

/** What a drawn area is and, in one line, what the rules do with it. `tone` colours the area. */
export interface ZoneKindDef {
  label: string;
  hint: string;
  tone: 'act' | 'watch';
  /** The event a person walking in raises; none for areas where people belong. */
  entry?: EventType;
  /** The event a car or motorcycle driving in raises (the core rules check it, like `entry`). */
  vehicleEntry?: EventType;
  /** An event a pack's own rules raise inside this kind of area, so screens can say the area raises events. */
  packEvent?: EventType;
}

/** Helpers a pack's rules get from the core rules run. */
export interface RuleContext {
  camera: Camera;
  /** This camera's areas (at least three corners each). */
  zones: Zone[];
  /** Video frame number at a time in seconds. */
  frameOf: (t: number) => number;
}

export interface CameraPack<E extends string = string, Z extends string = string> {
  /** Stable name; switches the matching UI slots on with the pack. */
  id: string;
  events: Record<E, EventDef>;
  zoneKinds: Record<Z, ZoneKindDef>;
  /** Fields the vision service adds to an analysis result for this pack. Each is kept on the video as JSON, in a
      videos column of the same name. */
  resultKeys: readonly string[];
  /** Events from this pack's findings in an analysed video. */
  eventsFromVideo?(video: Video, ctx: RuleContext): RawEvent[];
  /** Words added to an event's description about where it happened (for example "inside Bay 1 (decant bay)"). */
  zoneContext?(event: RawEvent, video: Video, zones: Zone[]): string | undefined;
  /** "no X was broken": what the pack checked, for a video without events; undefined when it checked nothing. */
  nothingFound?(video: Video): string | undefined;
  /** This pack's part of the live status, from the vision service's status body. */
  liveStatus?(raw: Record<string, unknown>): Partial<LiveStatus>;
}
