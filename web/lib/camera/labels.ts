/* Words and levels for the camera module, declared once. */
import type { Tone } from '../data';
import type { EventDef, ZoneKindDef } from './pack';
import { PACKS } from './packs';
import type { CameraEvent, CoreEventType, CoreZoneKind, EventType, Gear, Processing, Review, TrackedObject, Zone, ZoneKind } from './types';

export const GEAR_LABEL: Record<Gear, string> = { helmet: 'Helmet', vest: 'Safety vest', gloves: 'Gloves', hairnet: 'Hairnet', mask: 'Face mask' };
/** Objects the detector tracks besides people (FR-B1). */
export const OBJECT_LABEL: Record<TrackedObject, string> = { car: 'Car', motorcycle: 'Motorcycle', bottle: 'Bottle' };
export const GEARS = Object.keys(GEAR_LABEL) as Gear[];
/** Gear the vision service's model can see; keep in step with CLASSES in vision-service/ppe.py. */
export const MODEL_GEAR: readonly Gear[] = ['helmet', 'vest', 'gloves', 'mask'];

/** The core's own event types. Packs add theirs (packs.ts); look any type up with eventDef. Append only (training ids). */
const CORE_EVENTS: Record<CoreEventType, EventDef> = {
  restricted_zone_entry: { label: 'Restricted-area entry', short: 'Restricted area', tone: 'act', severity: 'high' },
  possible_missing_ppe: { label: 'Possible missing gear', short: 'Safety gear', tone: 'watch', severity: 'medium' },
  vehicle_in_walkway: {
    label: 'Vehicle in walkway', short: 'Vehicle', tone: 'act', severity: 'high', rule: 'No cars or motorcycles in walkways',
    note: 'car-3 or motorcycle-3 is a tracking number for this video only, not a number plate.',
  },
};
/** The core's types, each with its own filter and analytics column. */
export const CORE_EVENT_TYPES = Object.keys(CORE_EVENTS) as CoreEventType[];
const EVENTS: Record<string, EventDef> = Object.assign({}, CORE_EVENTS, ...PACKS.map((p) => p.events));
/** Event types in use (core first, then each pack's), for filters, reclassifying, rule modes and training classes. */
export const EVENT_TYPES = Object.keys(EVENTS) as EventType[];
export const isEventType = (type: unknown): type is EventType => typeof type === 'string' && Object.prototype.hasOwnProperty.call(EVENTS, type);
/** How an event type is shown and ranked. A stored type no pack in use knows (its pack is switched off) is shown by
    its name, at medium severity, so old data never breaks a screen. */
export const eventDef = (type: string): EventDef =>
  (isEventType(type) ? EVENTS[type] : undefined) ?? { label: type.replaceAll('_', ' '), short: type.replaceAll('_', ' '), tone: 'off', severity: 'medium' };
/** Groups of event types (EventDef.group), each one filter and one analytics column. */
export const EVENT_GROUPS = [...new Set(Object.values(EVENTS).flatMap((d) => (d.group ? [d.group] : [])))];
export const groupOf = (type: string): string | undefined => eventDef(type).group;

/** Area kinds (FR-B2). The core has restricted areas and walkways; packs add theirs. `tone` colours the area: kinds
    people must keep out of use the warning red, kinds where people belong amber. */
const CORE_ZONE_KINDS: Record<CoreZoneKind, ZoneKindDef> = {
  restricted: { label: 'Restricted area', hint: 'Anyone walking in is an event.', tone: 'act', entry: 'restricted_zone_entry' },
  walkway: {
    label: 'Walkway', hint: 'For people on foot. A car or motorcycle driving in is an event; people walking here are not.',
    tone: 'watch', vehicleEntry: 'vehicle_in_walkway',
  },
};
const ZONE_KIND: Record<string, ZoneKindDef> = Object.assign({}, CORE_ZONE_KINDS, ...PACKS.map((p) => p.zoneKinds));
/** Area kinds that can be drawn now. */
export const ZONE_KINDS = Object.keys(ZONE_KIND) as ZoneKind[];
/** An area kind; one whose pack is switched off is shown by its name and raises nothing. */
export const zoneKindDef = (kind: string): ZoneKindDef =>
  (ZONE_KINDS as string[]).includes(kind) ? ZONE_KIND[kind] : { label: kind.replaceAll('_', ' '), hint: '', tone: 'watch' };
/** The event types an area of this kind can raise; none for context-only kinds. */
export const zoneEvents = (kind: string): EventType[] => {
  const def = zoneKindDef(kind);
  return [def.entry, def.vehicleEntry, def.packEvent].filter((t): t is EventType => t !== undefined);
};

/** The rule an event broke, in words, for the event detail and the triage console. */
export function ruleOf(event: Pick<CameraEvent, 'type' | 'zoneId' | 'gear'>, zones: Zone[]): string {
  const def = eventDef(event.type);
  if (def.rule) return def.rule;
  if (event.zoneId) {
    const zone = zones.find((z) => z.id === event.zoneId);
    return `Stay out of ${zone?.name ?? 'restricted area'}${zone ? ` (${zoneKindDef(zone.kind).label.toLowerCase()})` : ''}`;
  }
  return event.gear ? `${GEAR_LABEL[event.gear]} required` : def.label;
}

export const REVIEW: Record<Review, { label: string; tone: Tone }> = {
  needs_review: { label: 'Needs review', tone: 'watch' },
  confirmed: { label: 'Accepted', tone: 'act' },
  false_alarm: { label: 'Rejected', tone: 'off' },
  escalated: { label: 'Escalated', tone: 'act' },
  merged: { label: 'Merged', tone: 'off' },
};
export const REVIEWS = Object.keys(REVIEW) as Review[];

/** Why an event is rejected (FR-D3). Kept with the decision, and later with the training label (FR-D5). */
export const REJECT_REASONS = ['Not a violation', 'Wrong object detected', 'Picture too poor to tell', 'Other'] as const;

export const PROCESSING: Record<Processing, { label: string; tone: Tone }> = {
  uploaded: { label: 'Uploaded', tone: 'off' },
  processing: { label: 'Processing', tone: 'watch' },
  completed: { label: 'Completed', tone: 'low' },
  failed: { label: 'Failed', tone: 'act' },
};

/** Overlay colours on dark video, one per level (same as the Live floor view). */
export const BOX_COLOR: Record<'act' | 'watch' | 'low', string> = { act: '#ff6a5a', watch: '#f6b43e', low: '#35c877' };
export const DRAFT_COLOR = '#e4f47a';
