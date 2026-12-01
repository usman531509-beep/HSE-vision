'use client';

/* Runs the live readings for one plant: a value per sensor every second, the last readings for each sparkline, and
   alerts raised when a sensor goes from normal to warning or alarm (and cleared when it is back to normal).
   Values are simulated until the edge gateway is connected: now and then a sensor rises, and "Test" forces one. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatValue, levelOf, sectionsFor, valueAt, type Excursion, type Level, type LiveSensor } from '@/lib/iot/live';
import type { IndustryKey } from '@/lib/iot/sensor-map';

const TICK_MS = 1000;
const HISTORY = 30;
const RANK: Record<Level, number> = { normal: 0, warn: 1, alarm: 2 };

export interface Reading { value: number; level: Level; text: string; history: number[] }
export interface Alert {
  id: string; sensor: LiveSensor; section: string; level: Level; text: string;
  at: string; clearedAt?: string; ack: boolean;
}

const clock = () => new Date().toLocaleTimeString('en-GB', { hour12: false });

export function useLive(plant: IndustryKey) {
  const sections = useMemo(() => sectionsFor(plant), [plant]);
  const sensors = useMemo(() => sections.flatMap((s) => s.sensors), [sections]);
  const names = useMemo(() => Object.fromEntries(sections.map((s) => [s.id, s.name])), [sections]);
  const sim = useRef({ t: 0, ex: new Map<string, Excursion>(), hist: new Map<string, number[]>(), level: new Map<string, Level>() });
  const [readings, setReadings] = useState<Record<string, Reading>>({});
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    // a fresh run per plant, with two rises already under way so the page opens with something to see
    const s = { t: 0, ex: new Map<string, Excursion>(), hist: new Map<string, number[]>(), level: new Map<string, Level>() };
    sim.current = s;
    setAlerts([]);
    const pick = () => sensors[Math.floor(Math.random() * sensors.length)];
    s.ex.set(pick().id, { start: -14, seconds: 60, f: 1.25 });
    s.ex.set(pick().id, { start: -10, seconds: 50, f: 0.85 });

    const tick = () => {
      const t = s.t;
      for (const [id, e] of s.ex) if (t > e.start + e.seconds) s.ex.delete(id);
      if (Math.random() < 0.06) {
        const x = pick();
        if (!s.ex.has(x.id)) s.ex.set(x.id, { start: t, seconds: 30 + Math.random() * 30, f: Math.random() < 0.5 ? 0.85 : 1.25 });
      }

      const next: Record<string, Reading> = {};
      const changes: { sensor: LiveSensor; from: Level; to: Level; text: string }[] = [];
      for (const x of sensors) {
        const value = valueAt(x, t, s.ex.get(x.id));
        const level = levelOf(x.profile, value);
        const text = formatValue(x.profile, value);
        const h = [...(s.hist.get(x.id) ?? []), value].slice(-HISTORY);
        s.hist.set(x.id, h);
        const from = s.level.get(x.id) ?? 'normal';
        if (from !== level) changes.push({ sensor: x, from, to: level, text });
        s.level.set(x.id, level);
        next[x.id] = { value, level, text, history: h };
      }
      setReadings(next);
      setAlerts((list) => applyChanges(list, changes, next, names));
      s.t += 1;
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [sensors, names]);

  /** Force a sensor to rise into alarm, to test the alert. */
  const test = useCallback((id: string) => {
    const s = sim.current;
    s.ex.set(id, { start: s.t, seconds: 40, f: 1.25 });
  }, []);
  const ack = useCallback((id: string) => setAlerts((l) => l.map((a) => (a.id === id ? { ...a, ack: true } : a))), []);

  return { sections, readings, alerts, test, ack };
}

/** Raise an alert when a sensor gets worse, upgrade it if it gets worse again, clear it when it is back to normal. */
function applyChanges(list: Alert[], changes: { sensor: LiveSensor; from: Level; to: Level; text: string }[], now: Record<string, Reading>, names: Record<string, string>): Alert[] {
  let out = list.map((a) => (!a.clearedAt && now[a.sensor.id] ? { ...a, text: now[a.sensor.id].text } : a));
  for (const c of changes) {
    const open = out.find((a) => a.sensor.id === c.sensor.id && !a.clearedAt);
    if (c.to === 'normal') {
      if (open) out = out.map((a) => (a === open ? { ...a, clearedAt: clock() } : a));
    } else if (!open) {
      out = [{ id: `${c.sensor.id}@${Date.now()}`, sensor: c.sensor, section: names[c.sensor.section], level: c.to, text: c.text, at: clock(), ack: false }, ...out];
    } else if (RANK[c.to] > RANK[open.level]) {
      out = out.map((a) => (a === open ? { ...a, level: c.to, ack: false } : a));
    }
  }
  return out.slice(0, 60);
}
