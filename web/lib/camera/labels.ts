/* Words and levels for the camera module, declared once. */
import type { Tone } from '../data';
import type { EventType, Gear, Processing, Review, SopRule } from './types';

export const GEAR_LABEL: Record<Gear, string> = { helmet: 'Helmet', vest: 'Safety vest', gloves: 'Gloves', hairnet: 'Hairnet', mask: 'Face mask' };
export const GEARS = Object.keys(GEAR_LABEL) as Gear[];
/** Gear the vision service's model can see; keep in step with CLASSES in vision-service/ppe.py. */
export const MODEL_GEAR: readonly Gear[] = ['helmet', 'vest', 'gloves', 'mask'];

export const EVENT: Record<EventType, { label: string; short: string; tone: Tone }> = {
  restricted_zone_entry: { label: 'Restricted-area entry', short: 'Restricted area', tone: 'act' },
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
/** Name for all SOP events together, in filters and totals. */
export const SOP_GROUP = 'Station SOP';

export const REVIEW: Record<Review, { label: string; tone: Tone }> = {
  needs_review: { label: 'Needs review', tone: 'watch' },
  confirmed: { label: 'Confirmed', tone: 'act' },
  false_alarm: { label: 'False alarm', tone: 'off' },
};

export const PROCESSING: Record<Processing, { label: string; tone: Tone }> = {
  uploaded: { label: 'Uploaded', tone: 'off' },
  processing: { label: 'Processing', tone: 'watch' },
  completed: { label: 'Completed', tone: 'low' },
  failed: { label: 'Failed', tone: 'act' },
};

/** Overlay colours on dark video, one per level (same as the Live floor view). */
export const BOX_COLOR: Record<'act' | 'watch' | 'low', string> = { act: '#ff6a5a', watch: '#f6b43e', low: '#35c877' };
export const DRAFT_COLOR = '#e4f47a';
