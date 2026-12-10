/* Simulated WBGT sensor gateway (server only). Stands in for the LoRa/4G gateway of pilot week 3:
   readings follow the live site forecast at the site's real time, plus each area's offset, with sensor noise
   and an optional hot-spot test. */
import { ALARM_FROM } from './alarms';
import { fmtClock } from './dates';
import { areas, wbgtSensors, type WbgtSensor } from './data';
import { HISTORY_LEN, TICK_MS, type History, type Snapshot } from './feed';
import type { WeatherSeries } from './outlook/series';
import { siteClock, siteForecast, type SiteForecast } from './site';
import { exposureOf } from './engine';
import { forecastWbgt } from './wbgt';

/** A hot-spot test adds at least `peak` °C, and always enough to cross the alarm line, so it shows the whole alarm path in any season. */
const SPIKE = { rampMs: 8000, holdMs: 60000, fadeMs: 30000, peak: 3.2, overAlarm: 0.8 } as const;

/* Kept on globalThis so the stream route and the spike route share one set of tests. */
const g = globalThis as typeof globalThis & { __heatGateway?: { spikes: Map<string, number> } };
const state = (g.__heatGateway ??= { spikes: new Map<string, number>() });

/** How far into its test a sensor is, 0 to 1. */
function spikeShare(id: string, ms: number): number {
  const t0 = state.spikes.get(id);
  if (t0 === undefined) return 0;
  const t = ms - t0;
  if (t < 0) return 0;
  if (t < SPIKE.rampMs) return t / SPIKE.rampMs;
  if (t < SPIKE.rampMs + SPIKE.holdMs) return 1;
  const fade = 1 - (t - SPIKE.rampMs - SPIKE.holdMs) / SPIKE.fadeMs;
  if (fade <= 0) state.spikes.delete(id);
  return Math.max(0, fade);
}

function readingAt(s: WbgtSensor, ms: number, site: SiteForecast): number {
  const area = areas.find((a) => a.zone === s.area);
  if (!area) throw new Error(`Sensor ${s.id} is placed in unknown area "${s.area}"`);
  // Deterministic noise, so every open browser sees the same reading for the same instant.
  const noise = 0.22 * Math.sin(ms / 9000 + s.phase) + 0.12 * Math.sin(ms / 3100 + 2 * s.phase) + 0.05 * Math.sin(ms / 1100 + 3 * s.phase);
  const base = forecastWbgt(site, site.now, exposureOf(area)) + area.offset + s.bias + noise;
  const spike = Math.max(SPIKE.peak, ALARM_FROM + SPIKE.overAlarm - base) * spikeShare(s.id, ms);
  const v = base + spike;
  return Math.round(v * 10) / 10;
}

const clock = (ms: number): string => fmtClock(siteClock(ms).hour, true);

/** Every sensor's reading at `ms`, stamped with the site's clock. */
export function snapshot(ms: number, weather: WeatherSeries): Snapshot {
  const site = siteForecast(weather, ms);
  return { at: clock(ms), values: Object.fromEntries(wbgtSensors.map((s) => [s.id, readingAt(s, ms, site)])) };
}

/** The last HISTORY_LEN ticks, so a new viewer's charts start full. */
export function history(ms: number, weather: WeatherSeries): History {
  const times = Array.from({ length: HISTORY_LEN }, (_, i) => ms - (HISTORY_LEN - 1 - i) * TICK_MS);
  const snaps = times.map((t) => snapshot(t, weather));
  return {
    at: snaps.map((s) => s.at),
    values: Object.fromEntries(wbgtSensors.map((s) => [s.id, snaps.map((x) => x.values[s.id])])),
  };
}

export function triggerSpike(id: string): boolean {
  if (!wbgtSensors.some((s) => s.id === id)) return false;
  state.spikes.set(id, Date.now());
  return true;
}
