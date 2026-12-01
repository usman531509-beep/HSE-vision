/* Live sensor readings for every plant section: each mapped data point becomes one sensor per code, with a normal value
   and warning / alarm limits, so the Sensor map page can show values and raise alerts. Values are simulated until the
   edge gateway is connected. Limits are starting points; the site HSE officer sets the real ones. */
import { existingPoint, INDUSTRIES, newSensor, type IndustryKey } from './sensor-map';

export type Level = 'normal' | 'warn' | 'alarm';
export const LEVEL_LABEL: Record<Level, string> = { normal: 'Normal', warn: 'Warning', alarm: 'Alarm' };

/** Numeric: limits crossed going up ('high') or down ('low'). Event: the value is an index into `events`. */
export type Profile =
  | { unit: string; normal: number; warn: number; alarm: number; dir: 'high' | 'low'; digits: number }
  | { events: [string, Level][] };

const hi = (unit: string, normal: number, warn: number, alarm: number, digits = 0): Profile => ({ unit, normal, warn, alarm, dir: 'high', digits });
const lo = (unit: string, normal: number, warn: number, alarm: number, digits = 0): Profile => ({ unit, normal, warn, alarm, dir: 'low', digits });
const ev = (...events: [string, Level][]): Profile => ({ events });

/** Default profile per point code. */
export const PROFILES: Record<string, Profile> = {
  // built into machines
  RUN: ev(['Running', 'normal'], ['Stopped', 'normal'], ['Tripped', 'warn']),
  SPD: hi('% rated', 92, 105, 115),
  AMP: hi('% rated', 70, 95, 110),
  FLT: ev(['No fault', 'normal'], ['Fault stop', 'warn'], ['Trip', 'alarm']),
  ESTOP: ev(['Not pressed', 'normal'], ['Pressed', 'alarm']),
  GUARD: ev(['Closed', 'normal'], ['Open while running', 'alarm']),
  TMP: hi('°C', 75, 90, 100),
  PRS: hi('bar', 6, 8, 9, 1),
  LVL: hi('%', 60, 85, 95),
  FLOW: lo('m³/h', 50, 35, 25),
  VIB: hi('mm/s', 2.5, 7.1, 11, 1),
  SIS: ev(['Healthy', 'normal'], ['Trip', 'alarm']),
  GASP: hi('ppm', 2, 25, 35),
  FIREP: ev(['Normal', 'normal'], ['Fault', 'warn'], ['Fire alarm', 'alarm']),
  KW: hi('% load', 65, 90, 100),
  // external sensors we add
  NH3: hi('ppm', 3, 25, 35),
  H2S: hi('ppm', 0.2, 1, 5, 1),
  CL2: hi('ppm', 0.05, 0.5, 1, 2),
  CO: hi('ppm', 3, 25, 100),
  NO2: hi('ppm', 0.1, 1, 3, 1),
  SO2: hi('ppm', 0.1, 1, 2, 1),
  TOX: hi('ppm', 1, 10, 20),
  LEL: hi('%LEL', 0, 10, 20),
  O2: lo('% vol', 20.9, 19.5, 18, 1),
  VOC: hi('ppm', 5, 50, 100),
  PM10: hi('mg/m³', 0.08, 0.2, 0.5, 2),
  DBA: hi('dBA', 78, 85, 95),
  WBGT: hi('°C', 28, 30, 32, 1),
  RH: hi('%RH', 55, 75, 85),
  DTMP: hi('°C', 120, 160, 200),
  SPARK: ev(['No sparks', 'normal'], ['Spark detected', 'alarm']),
  FLAME: ev(['No flame', 'normal'], ['Flame detected', 'alarm']),
  LEAK: ev(['Dry', 'normal'], ['Leak detected', 'alarm']),
  EYE: ev(['Not in use', 'normal'], ['In use', 'alarm']),
  DOOR: ev(['Locked', 'normal'], ['Open under pressure', 'alarm']),
  LOTO: ev(['No work', 'normal'], ['Work without lockout', 'alarm']),
  EARTH: ev(['Earthed', 'normal'], ['Not earthed', 'alarm']),
  PULL: ev(['Normal', 'normal'], ['Pulled', 'alarm']),
  BTMP: hi('°C', 55, 75, 90),
  VIBN: hi('mm/s', 2.5, 7.1, 11, 1),
  PTMP: hi('°C', 35, 50, 60),
  PH: hi('pH', 7.5, 8.5, 9, 1),
  COD: hi('mg/L', 120, 200, 250),
  EFLOW: hi('m³/h', 40, 55, 60),
  WIND: hi('m/s', 3, 12, 18, 1),
  PROX: lo('m', 8, 3, 1.5, 1),
  AIRF: lo('m/s', 0.6, 0.5, 0.4, 2),
};

/** Machine-specific limits where the default would be wrong. Key: `machine:code`. */
const OVERRIDES: Record<string, Profile> = {
  'Steam boiler:PRS': hi('bar', 10.2, 11.5, 12.5, 1),
  'Steam boiler:LVL': lo('%', 50, 35, 25),
  'Steam boiler:TMP': hi('°C', 215, 250, 290),
  'Thermic fluid heater:TMP': hi('°C', 280, 295, 310),
  'Thermic fluid heater:FLOW': lo('m³/h', 60, 45, 35),
  'Air compressor:PRS': hi('bar', 7, 8.5, 9.5, 1),
  'Air compressor:TMP': hi('°C', 85, 100, 110),
  'Stenter:TMP': hi('°C', 190, 210, 225),
  'Jet / beam / package machine:TMP': hi('°C', 128, 136, 140),
  'Jet / beam / package machine:PRS': hi('bar', 2.5, 3.2, 3.5, 1),
  'Reactor:TMP': hi('°C', 85, 95, 105),
  'Reactor:PRS': hi('bar', 2, 3, 3.5, 1),
  'Perimeter:NH3': hi('ppm', 3, 25, 150),
  'Tank / sphere:PRS': hi('bar', 7, 9, 10, 1),
};

export const profileFor = (machine: string, code: string): Profile => OVERRIDES[`${machine}:${code}`] ?? PROFILES[code];

/* ---------- sections and sensors ---------- */
export type Kind = 'built-in' | 'external';
export interface LiveSensor { id: string; section: string; machine: string; code: string; name: string; kind: Kind; profile: Profile }
export interface Section { id: string; name: string; utility: boolean; sensors: LiveSensor[] }
export const PLANTS = INDUSTRIES.filter((i) => i.key !== 'shared');

/** A plant's sections: its own areas, then the utilities every plant has (boiler house, ETP, ...). */
export function sectionsFor(plant: IndustryKey): Section[] {
  const own = INDUSTRIES.find((i) => i.key === plant)!;
  const shared = INDUSTRIES.find((i) => i.key === 'shared')!;
  return [...own.areas.map((a) => ({ a, utility: false })), ...shared.areas.map((a) => ({ a, utility: true }))].map(({ a, utility }) => {
    const id = `${plant}:${a.name}`;
    return {
      id, name: a.name, utility,
      sensors: a.points.flatMap((p, i) => p.codes.map((code) => ({
        id: `${id}:${i}:${code}`, section: id, machine: p.machine, code,
        name: p.codes.length > 1 ? (existingPoint(code)?.name ?? newSensor(code)?.name ?? code) : p.data,
        kind: (p.status === 'new' ? 'external' : 'built-in') as Kind,
        profile: profileFor(p.machine, code),
      }))),
    };
  });
}

/* ---------- reading ---------- */
export function levelOf(p: Profile, v: number): Level {
  if ('events' in p) return p.events[Math.round(v)]?.[1] ?? 'normal';
  if (p.dir === 'low') return v <= p.alarm ? 'alarm' : v <= p.warn ? 'warn' : 'normal';
  return v >= p.alarm ? 'alarm' : v >= p.warn ? 'warn' : 'normal';
}

export function formatValue(p: Profile, v: number): string {
  if ('events' in p) return p.events[Math.round(v)]?.[0] ?? '—';
  return `${v.toFixed(p.digits)} ${p.unit}`;
}

export function limitsText(p: Profile): string {
  if ('events' in p) return p.events.filter(([, l]) => l !== 'normal').map(([s]) => s).join(' · ');
  const sign = p.dir === 'low' ? '≤' : '≥';
  return `Warning ${sign} ${p.warn} · Alarm ${sign} ${p.alarm} ${p.unit}`;
}

/** A rise (or fall, for 'low' sensors) toward `f` × the alarm distance: f 0.8 reaches warning, 1.2 reaches alarm. */
export interface Excursion { start: number; seconds: number; f: number }

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };

/** Value at time t (seconds): normal plus a little sensor noise, plus an excursion if one is running. */
export function valueAt(s: LiveSensor, t: number, ex?: Excursion): number {
  const p = s.profile;
  const k = ex ? envelope((t - ex.start) / ex.seconds) : 0;
  if ('events' in p) {
    if (k < 0.5) return 0;
    const worst = p.events.findIndex(([, l]) => l === 'alarm');
    return worst === -1 ? p.events.length - 1 : worst;
  }
  const span = p.alarm - p.normal;
  const ph = hash(s.id);
  const noise = (p.warn - p.normal) * 0.08 * (Math.sin(t * 0.7 + ph) + 0.5 * Math.sin(t * 1.9 + 2 * ph));
  const v = p.normal + noise + span * (ex?.f ?? 0) * k;
  return Math.max(0, v);
}

/** 0 → 1 → 0 over the excursion: rise for 30 %, hold for 40 %, fall for 30 %. */
function envelope(x: number): number {
  if (x <= 0 || x >= 1) return 0;
  if (x < 0.3) return x / 0.3;
  if (x < 0.7) return 1;
  return (1 - x) / 0.3;
}
