/* HeatShield risk engine: one score per area per shift, from forecast WBGT (or the live sensor
   reading during the current shift), the work planned there and the area's heat-incident history
   (last summer plus the past year's real heat alarms, which arrive with the SiteForecast). Pure. */
import { areas, jobs, SHIFT_HOURS, SHIFTS, wbgtSensors, type DayIndex, type HeatArea, type Job, type JobKind, type Shift, type Workload } from './data';
import { equivalentLoad } from './exposure';
import type { SiteForecast } from './site';
import { forecastWbgt, hottestHour, type Exposure } from './wbgt';

/** Latest reading per sensor id, °C WBGT. */
export type LiveReadings = Record<string, number>;
export type SlotTime = 'past' | 'now' | 'next';

/** Score at which an area-shift needs action, the same line as every other risk score in the app. */
export const ACT_FROM = 70;
export const WEIGHTS = { heat: 0.6, work: 0.25, history: 0.15 } as const;
/** WBGT that maps to 0 and to 100 on the heat part of the score. */
const HEAT_RANGE = { floor: 26, ceil: 34 } as const;
const WORKLOAD: Record<Workload, number> = { Light: 30, Moderate: 55, Heavy: 80 };
const KIND_EXTRA: Record<JobKind, number> = { 'Hot work': 15, 'Confined space': 20, Outdoor: 10 };
const HISTORY_PER_EVENT = 20;

export interface Cell {
  area: HeatArea;
  day: DayIndex;
  shift: Shift;
  time: SlotTime;
  wbgt: number;
  peakHour: number;
  source: 'forecast' | 'sensor';
  parts: { heat: number; work: number; history: number };
  score: number;
  jobs: Job[];
  /** Real heat alarms in the area over the past year; undefined until they have loaded. */
  alarms?: number;
}

const clamp = (v: number): number => Math.min(100, Math.max(0, v));

/** Indoor areas start from shade WBGT (their own heat is the offset); outdoor areas from WBGT in the sun. */
export const exposureOf = (area: HeatArea): Exposure => (area.setting === 'Indoor' ? 'shade' : 'sun');

export function slotTime(day: DayIndex, shift: Shift, now: number): SlotTime {
  const start = day * 24 + shift.start;
  if (now >= start + SHIFT_HOURS) return 'past';
  return now >= start ? 'now' : 'next';
}

/** The shift running now on day 0, else the next to start (before 06:00 the running night shift began yesterday). */
export function liveShift(now: number): Shift {
  return SHIFTS.find((s) => slotTime(0, s, now) === 'now') ?? SHIFTS.find((s) => slotTime(0, s, now) === 'next') ?? SHIFTS[SHIFTS.length - 1];
}

/** Forecast hours a slot covers, from now onward for the current shift. */
function slotHours(day: DayIndex, shift: Shift, time: SlotTime, site: SiteForecast): number[] {
  const start = day * 24 + shift.start;
  const from = time === 'now' ? Math.floor(site.now) : start;
  const hours: number[] = [];
  for (let h = from; h < start + SHIFT_HOURS && h < site.wbgt.sun.length; h++) hours.push(h);
  return hours;
}

/** Hottest live reading among an area's sensors, if it has any. */
export function areaLive(zone: string, live: LiveReadings): number | undefined {
  const values = wbgtSensors.filter((s) => s.area === zone && live[s.id] !== undefined).map((s) => live[s.id]);
  return values.length ? Math.max(...values) : undefined;
}

/** WBGT now in an area: its hottest sensor, else the forecast for this hour. */
export function areaNow(area: HeatArea, live: LiveReadings, site: SiteForecast): number {
  return areaLive(area.zone, live) ?? forecastWbgt(site, site.now, exposureOf(area)) + area.offset;
}

export function jobExposure(job: Job): number {
  return clamp(WORKLOAD[job.workload] + (job.kind ? KIND_EXTRA[job.kind] : 0));
}

/** The heat part of a score, 0–100, from a WBGT reading. Also drives the 3D heat field. */
export function heatPart(wbgt: number): number {
  return Math.round(clamp(((wbgt - HEAT_RANGE.floor) / (HEAT_RANGE.ceil - HEAT_RANGE.floor)) * 100));
}

/** The WBGT the hardest job in a slot amounts to, after its work rate and clothing (./exposure.ts).
    Routine work in the area is the reference the bands are written for, so it never counts below the reading. */
export const slotWbgt = (wbgt: number, here: Job[]): number => Math.max(wbgt, ...here.map((j) => equivalentLoad(wbgt, j).wbgt));

/** Score from a WBGT, the work planned in an area and its real heat alarms this past year. Shared by the shift grid and the 7-day outlook. */
export function scoreFrom(area: HeatArea, wbgt: number, here: Job[] = [], alarms = 0): Pick<Cell, 'parts' | 'score'> {
  const parts = {
    heat: heatPart(slotWbgt(wbgt, here)),
    work: Math.round(Math.max(area.routine, ...here.map(jobExposure))),
    history: clamp((area.lastSummer + alarms) * HISTORY_PER_EVENT),
  };
  return { parts, score: Math.round(parts.heat * WEIGHTS.heat + parts.work * WEIGHTS.work + parts.history * WEIGHTS.history) };
}

export function scoreCell(area: HeatArea, day: DayIndex, shift: Shift, live: LiveReadings, site: SiteForecast): Cell {
  const time = slotTime(day, shift, site.now);
  const hours = slotHours(day, shift, time, site);
  const exposure = exposureOf(area);
  const peakHour = hottestHour(site, hours, exposure);
  const predicted = forecastWbgt(site, peakHour, exposure) + area.offset;
  // During the current shift the sensor is the truth for now; the forecast still covers the hours left.
  const sensor = time === 'now' ? areaLive(area.zone, live) : undefined;
  const useSensor = sensor !== undefined && sensor >= predicted;
  const wbgt = useSensor ? sensor : predicted;

  const here = jobs.filter((j) => j.area === area.zone && j.day === day && j.shift === shift.id);
  const alarms = site.alarms ? (site.alarms[area.zone] ?? 0) : undefined;
  const { parts, score } = scoreFrom(area, wbgt, here, alarms);
  return { area, day, shift, time, wbgt, peakHour, source: useSensor ? 'sensor' : 'forecast', parts, score, jobs: here, alarms };
}

/** Every area × shift for a day, one row per area. */
export function scoreDay(day: DayIndex, live: LiveReadings, site: SiteForecast): Cell[][] {
  return areas.map((a) => SHIFTS.map((s) => scoreCell(a, day, s, live, site)));
}

/** All slots still ahead across the 48 h window, for finding a cooler time. */
export function futureCells(area: HeatArea, live: LiveReadings, site: SiteForecast): Cell[] {
  return ([0, 1] as DayIndex[]).flatMap((d) => SHIFTS.map((s) => scoreCell(area, d, s, live, site))).filter((c) => c.time === 'next');
}

export const cellKey = (c: Pick<Cell, 'day' | 'shift'> & { area: { zone: string } }): string => `${c.day}|${c.area.zone}|${c.shift.id}`;
