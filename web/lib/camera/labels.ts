/* Words and levels for the camera module, declared once. */
import type { Tone } from '../data';
import type { CameraEvent, EventType, Gear, Processing, Review, SopRule, TrackedObject, Zone, ZoneKind } from './types';

export const GEAR_LABEL: Record<Gear, string> = { helmet: 'Helmet', vest: 'Safety vest', gloves: 'Gloves', hairnet: 'Hairnet', mask: 'Face mask' };
/** Objects the detector tracks besides people (FR-B1). */
export const OBJECT_LABEL: Record<TrackedObject, string> = { car: 'Car', motorcycle: 'Motorcycle', bottle: 'Bottle' };
export const GEARS = Object.keys(GEAR_LABEL) as Gear[];
/** Gear the vision service's model can see; keep in step with CLASSES in vision-service/ppe.py. */
export const MODEL_GEAR: readonly Gear[] = ['helmet', 'vest', 'gloves', 'mask'];

export const EVENT: Record<EventType, { label: string; short: string; tone: Tone }> = {
  restricted_zone_entry: { label: 'Restricted-area entry', short: 'Restricted area', tone: 'act' },
  tank_area_entry: { label: 'Person in the tank area', short: 'Tank area', tone: 'act' },
  generator_entry: { label: 'Person at the generator', short: 'Generator', tone: 'act' },
  possible_missing_ppe: { label: 'Possible missing gear', short: 'Safety gear', tone: 'watch' },
  fire_smoke: { label: 'Fire or smoke', short: 'Fire / smoke', tone: 'act' },
  smoking: { label: 'Smoking at the station', short: 'Smoking', tone: 'act' },
  spill: { label: 'Fuel spill near the tanker', short: 'Spill', tone: 'act' },
  tanker_moved: { label: 'Tanker moved during unloading', short: 'Tanker moved', tone: 'act' },
  no_extinguisher: { label: 'No extinguisher near the tanker', short: 'No extinguisher', tone: 'watch' },
  no_attendant: { label: 'No attendant near the tanker', short: 'No attendant', tone: 'watch' },
  no_cones: { label: 'Tanker not coned off', short: 'No cones', tone: 'watch' },
  no_vest: { label: 'No vest near the tanker', short: 'No vest', tone: 'watch' },
};

/** Area kinds (FR-B2): what each is called and, in one line, what the rules do with it. `tone` colours the area:
    kinds that raise an event on entry use the warning red, context-only kinds amber. */
export const ZONE_KIND: Record<ZoneKind, { label: string; hint: string; tone: 'act' | 'watch' }> = {
  restricted: { label: 'Restricted area', hint: 'Anyone walking in is an event.', tone: 'act' },
  tank_area: { label: 'Tank area', hint: 'Underground tank fill points and vents. Anyone walking in is a high-severity event.', tone: 'act' },
  generator: { label: 'Generator', hint: 'Generator or electrical room. Anyone walking in is a high-severity event.', tone: 'act' },
  decant: { label: 'Decant bay', hint: 'Where the tanker unloads. People belong here; events inside it say so, to help judge SOP findings.', tone: 'watch' },
  pump_island: { label: 'Pump island', hint: 'Customers and attendants belong here, so no event by itself; events inside it say so.', tone: 'watch' },
};
export const ZONE_KINDS = Object.keys(ZONE_KIND) as ZoneKind[];

/** The SOP rule behind each SOP event, worded as the rule (hse_ml configs/sop_rules.yaml; PROPOSED, not the official station SOP). */
export const SOP_RULE: Record<SopRule, string> = {
  tanker_moved: 'Tanker stays still during unloading',
  no_extinguisher: 'Extinguisher near the tanker during unloading',
  no_attendant: 'Attendant near the tanker during unloading',
  no_cones: 'Cones or barriers on at least 2 sides of the tanker',
  no_vest: 'Everyone near the tanker wears a vest',
  fire_smoke: 'No fire or smoke anywhere',
  smoking: 'No smoking at the station',
  spill: 'No fuel spill near the tanker',
};
export const isSop = (type: EventType): type is SopRule => type in SOP_RULE;
/** What the SOP models detect, by their class names (vision-service/sop.py MODELS). */
export const SOP_CLASS_LABEL: Record<string, string> = {
  tanker: 'Tanker', person: 'Person', extinguisher: 'Extinguisher', cone: 'Cone', barrier: 'Barrier', vest: 'Vest',
  no_vest: 'No vest', fire: 'Fire', smoke: 'Smoke', spill: 'Spill', cigarette: 'Cigarette', smoking_person: 'Person smoking',
};
/** Classes that are themselves a hazard, shown in the warning colour in the live panel. */
export const SOP_HAZARD_CLASSES = new Set(['no_vest', 'fire', 'smoke', 'spill', 'cigarette', 'smoking_person']);
/** The rule an event broke, in words, for the event detail and the triage console. */
export function ruleOf(event: Pick<CameraEvent, 'type' | 'zoneId' | 'gear'>, zones: Zone[]): string {
  if (isSop(event.type)) return SOP_RULE[event.type];
  if (event.zoneId) {
    const zone = zones.find((z) => z.id === event.zoneId);
    return `Stay out of ${zone?.name ?? 'restricted area'}${zone ? ` (${ZONE_KIND[zone.kind].label.toLowerCase()})` : ''}`;
  }
  return event.gear ? `${GEAR_LABEL[event.gear]} required` : EVENT[event.type].label;
}

/** Name for all SOP events together, in filters and totals. */
export const SOP_GROUP = 'Station SOP';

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
