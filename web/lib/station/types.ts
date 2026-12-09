/* Petrol-station pack: the data shapes it adds to the camera core. */
import type { Box } from '../camera/types';

/** Station SOP rules the vision service checks; a broken rule becomes an event of that type.
    Keep in step with RULES in the vision service's station SOP module. */
export type SopRule = 'tanker_moved' | 'no_extinguisher' | 'no_attendant' | 'no_cones' | 'no_vest' | 'fire_smoke' | 'smoking' | 'spill';
/** Station area kinds (FR-B2). tank_area and generator raise an event when a person walks in; decant (the tanker
    unloading bay) and pump_island only add context to events inside them. */
export type StationZoneKind = 'decant' | 'pump_island' | 'tank_area' | 'generator';
/** bottle_at_pump: a bottle held at a pump island, where fuel must not be sold into loose containers. */
export type StationEventType = SopRule | 'tank_area_entry' | 'generator_entry' | 'bottle_at_pump';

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

/** What the pack adds to a video: the SOP results, absent for videos analysed before SOP checks existed.
    `sop` is also the field name on the vision service's results and the videos column. */
export interface StationVideo { sop?: SopCheck }

/** The pack's types, for the registry (lib/camera/packs.ts). */
export interface StationTypes { event: StationEventType; zone: StationZoneKind; video: StationVideo }
