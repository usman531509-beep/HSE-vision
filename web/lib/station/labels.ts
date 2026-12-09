/* Petrol-station pack: words, levels and colours for its event types and area kinds, declared once. */
import type { EventDef, ZoneKindDef } from '../camera/pack';
import type { SopRule, StationEventType, StationZoneKind } from './types';

/** Name for all SOP events together, in filters and totals. */
export const SOP_GROUP = 'Station SOP';
const SOP_NOTE = 'Station SOP rules are proposed, not the official station SOP. Check the evidence before acting.';
/** One SOP rule's event: `rule` is worded as the rule (hse_ml configs/sop_rules.yaml; PROPOSED, not the official station SOP). */
const sop = (def: Omit<EventDef, 'group' | 'note'>): EventDef => ({ ...def, group: SOP_GROUP, note: SOP_NOTE });

export const STATION_EVENTS: Record<StationEventType, EventDef> = {
  tank_area_entry: { label: 'Person in the tank area', short: 'Tank area', tone: 'act', severity: 'high' },
  generator_entry: { label: 'Person at the generator', short: 'Generator', tone: 'act', severity: 'high' },
  fire_smoke: sop({ label: 'Fire or smoke', short: 'Fire / smoke', tone: 'act', severity: 'critical', rule: 'No fire or smoke anywhere' }),
  smoking: sop({ label: 'Smoking at the station', short: 'Smoking', tone: 'act', severity: 'critical', rule: 'No smoking at the station' }),
  spill: sop({ label: 'Fuel spill near the tanker', short: 'Spill', tone: 'act', severity: 'critical', rule: 'No fuel spill near the tanker' }),
  tanker_moved: sop({ label: 'Tanker moved during unloading', short: 'Tanker moved', tone: 'act', severity: 'critical', rule: 'Tanker stays still during unloading' }),
  no_extinguisher: sop({ label: 'No extinguisher near the tanker', short: 'No extinguisher', tone: 'watch', severity: 'high', rule: 'Extinguisher near the tanker during unloading' }),
  no_attendant: sop({ label: 'No attendant near the tanker', short: 'No attendant', tone: 'watch', severity: 'high', rule: 'Attendant near the tanker during unloading' }),
  no_cones: sop({ label: 'Tanker not coned off', short: 'No cones', tone: 'watch', severity: 'high', rule: 'Cones or barriers on at least 2 sides of the tanker' }),
  no_vest: sop({ label: 'No vest near the tanker', short: 'No vest', tone: 'watch', severity: 'high', rule: 'Everyone near the tanker wears a vest' }),
  // The bottle class comes from a general-purpose detector that often misses or mistakes small bottles at CCTV
  // distance, so this rule starts in shadow until reviews show it is precise enough to alert on.
  bottle_at_pump: {
    label: 'Bottle at a pump', short: 'Bottle at pump', tone: 'watch', severity: 'high', defaultMode: 'shadow',
    rule: 'No fuel sold into bottles or loose containers',
    note: 'Bottles are found by a general-purpose detector and are easy to miss or mistake at camera distance. This rule starts in shadow mode: switch it to Live under Camera setup → Rules once reviews show it is reliable.',
  },
};

export const isSop = (type: string): type is SopRule => STATION_EVENTS[type as StationEventType]?.group === SOP_GROUP;

/** Station area kinds (FR-B2). Kinds that raise an event on entry use the warning red, context-only kinds amber. */
export const STATION_ZONE_KINDS: Record<StationZoneKind, ZoneKindDef> = {
  tank_area: { label: 'Tank area', hint: 'Underground tank fill points and vents. Anyone walking in is a high-severity event.', tone: 'act', entry: 'tank_area_entry' },
  generator: { label: 'Generator', hint: 'Generator or electrical room. Anyone walking in is a high-severity event.', tone: 'act', entry: 'generator_entry' },
  decant: { label: 'Decant bay', hint: 'Where the tanker unloads. People belong here; events inside it say so, to help judge SOP findings.', tone: 'watch' },
  pump_island: {
    label: 'Pump island', hint: 'Customers and attendants belong here, so people are not an event; a bottle held here is. Other events inside it say so.',
    tone: 'watch', packEvent: 'bottle_at_pump',
  },
};

/** What the SOP models detect, by their class names (the vision service's SOP MODELS). */
export const SOP_CLASS_LABEL: Record<string, string> = {
  tanker: 'Tanker', person: 'Person', extinguisher: 'Extinguisher', cone: 'Cone', barrier: 'Barrier', vest: 'Vest',
  no_vest: 'No vest', fire: 'Fire', smoke: 'Smoke', spill: 'Spill', cigarette: 'Cigarette', smoking_person: 'Person smoking',
};
/** Classes that are themselves a hazard, shown in the warning colour in the live panel. */
export const SOP_HAZARD_CLASSES = new Set(['no_vest', 'fire', 'smoke', 'spill', 'cigarette', 'smoking_person']);
