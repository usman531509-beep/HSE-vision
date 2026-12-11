/* HeatShield: sample inputs for the heat-risk engine (pilot preview).
   Areas reuse the zone names in ../data.ts; jobs point at existing permits, actions and inspections by id. */

export type ShiftId = 'A' | 'B' | 'C';
export type DayIndex = 0 | 1;
export type Workload = 'Light' | 'Moderate' | 'Heavy';
export type JobKind = 'Hot work' | 'Confined space' | 'Outdoor';
/** What the crew wears, for the clothing adjustment in ./exposure.ts. */
export type Clothing = 'Work clothes' | 'Double-layer coveralls' | 'Polyolefin coveralls' | 'Vapour-barrier suit';
/** A first heat job ever, or back after a week or more away (leave, illness): see ./acclimatisation.ts. */
export type AcclimPlan = 'new' | 'returning';

export interface Shift { id: ShiftId; start: number; label: string }
export interface HeatArea {
  zone: string;
  setting: 'Indoor' | 'Outdoor';
  /** °C WBGT above the site forecast (shade WBGT indoors, sun WBGT outdoors): process heat indoors, heat reflected off steel and concrete outdoors. Sample values until calibrated from sensor history. */
  offset: number;
  /** Exposure from routine work in the area, 0–100. */
  routine: number;
  /** Heat-related incidents and near misses in the area last summer (sample figures): the baseline that this year's
      real heat alarms are added to (./history.ts). */
  lastSummer: number;
}
/** `clothing` is left out for ordinary work clothes. */
export interface Job { ref: string; area: string; day: DayIndex; shift: ShiftId; start: string; workload: Workload; kind?: JobKind; clothing?: Clothing }
/** A worker still acclimatising. `day` is the day of their plan today, 1 for the first. */
export interface HeatWorker { name: string; area: string; plan: AcclimPlan; day: number }
export interface WbgtSensor { id: string; area: string; spot: string; bias: number; phase: number }

export const SHIFT_HOURS = 8;
export const SHIFTS: Shift[] = [
  { id: 'A', start: 6, label: '06–14' },
  { id: 'B', start: 14, label: '14–22' },
  { id: 'C', start: 22, label: '22–06' },
];
/** Day 0 and day 1 of the plan. Their dates come from the live forecast (`dayLabel` with `SiteForecast.start`). */
export const DAY_NAMES = ['Today', 'Tomorrow'] as const satisfies Record<DayIndex, string>;
export const BRIEFING_SENT = '06:30';

export const areas: HeatArea[] = [
  { zone: 'Line 2 · Molders', setting: 'Indoor', offset: 2.5, routine: 60, lastSummer: 4 },
  { zone: 'Zone 4 · Packing', setting: 'Indoor', offset: 1.5, routine: 50, lastSummer: 3 },
  { zone: 'Press 3', setting: 'Indoor', offset: 1.0, routine: 50, lastSummer: 1 },
  { zone: 'Compressor', setting: 'Indoor', offset: 2.0, routine: 25, lastSummer: 2 },
  { zone: 'Tank B', setting: 'Outdoor', offset: 0.5, routine: 20, lastSummer: 2 },
  { zone: 'Dock 1', setting: 'Outdoor', offset: 0.5, routine: 50, lastSummer: 3 },
];

/** Planned work, read from the permit schedule, actions and inspections. */
export const jobs: Job[] = [
  { ref: 'PTW-1182', area: 'Line 2 · Molders', day: 0, shift: 'B', start: '17:50', workload: 'Moderate' },
  { ref: 'PTW-1185', area: 'Compressor', day: 0, shift: 'B', start: '15:30', workload: 'Heavy', kind: 'Hot work', clothing: 'Double-layer coveralls' },
  { ref: 'PTW-1187', area: 'Tank B', day: 0, shift: 'B', start: '18:10', workload: 'Moderate', kind: 'Confined space', clothing: 'Polyolefin coveralls' },
  { ref: 'PTW-1191', area: 'Compressor', day: 1, shift: 'A', start: '10:00', workload: 'Heavy', kind: 'Hot work', clothing: 'Double-layer coveralls' },
  { ref: 'Chemical store and eyewash', area: 'Tank B', day: 1, shift: 'A', start: '09:00', workload: 'Light' },
  { ref: 'CA-109', area: 'Dock 1', day: 1, shift: 'B', start: '14:30', workload: 'Moderate', kind: 'Outdoor' },
  { ref: 'CA-119', area: 'Press 3', day: 1, shift: 'B', start: '15:00', workload: 'Moderate' },
];

/** Sample roster of workers on an acclimatisation plan, until it comes from the HR start and leave records. */
export const heatWorkers: HeatWorker[] = [
  { name: 'Bilal Ahmed', area: 'Line 2 · Molders', plan: 'new', day: 2 },
  { name: 'Asif Khan', area: 'Compressor', plan: 'returning', day: 1 },
  { name: 'Kamran Shah', area: 'Dock 1', plan: 'new', day: 4 },
];

/** Pilot week 3: three WBGT sensors in one hot zone (Line 2 and the packing line it feeds). */
export const wbgtSensors: WbgtSensor[] = [
  { id: 'WB-01', area: 'Line 2 · Molders', spot: 'Molder 1 aisle', bias: 0.3, phase: 0.4 },
  { id: 'WB-02', area: 'Line 2 · Molders', spot: 'Molder 3 aisle', bias: -0.2, phase: 2.1 },
  { id: 'WB-03', area: 'Zone 4 · Packing', spot: 'Station 4B', bias: 0.1, phase: 4.3 },
];

/** Pilot week 2 back-test against last summer (sample figures). */
export const backtest = { flagged: 11, total: 13, season: 'May–Sep 2026' };
