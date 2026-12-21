'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Advice } from '@/lib/heat/advice';
import { stillAcclimatising } from '@/lib/heat/acclimatisation';
import { areas, DAY_NAMES, heatWorkers, wbgtSensors } from '@/lib/heat/data';
import { frameAt, type DayFrame } from '@/lib/heat/day-frames';
import { areaNow, heatPart, type Cell } from '@/lib/heat/engine';
import { crewMinutes } from '@/lib/heat/exposure';
import { fmtHour, fmtWbgt, forecastWbgt, peakHour, workRest } from '@/lib/heat/wbgt';
import type { SensorFeed } from '../../heat/use-sensor-feed';
import { Card, Dot, Legend, lvl, meta, Sq } from '../../ui';
import { useHse } from '../../state';
import { DayPlayer } from './day-player';
import type { HeatScene, ScenePlay, SceneState } from './scene/scene';
import { SceneControls, type ViewAction } from './scene-controls';
import { SceneLoader } from './scene-loader';
import { useSite } from './site/context';

const FEED = { live: ['low', 'Streaming'], connecting: ['watch', 'Connecting'], lost: ['act', 'Feed lost'] } as const;
const LAYOUT = {
  zones: areas.map((a) => a.zone),
  sensors: wbgtSensors.map((s) => ({ id: s.id, area: s.area })),
  newIn: [...new Set(stillAcclimatising(heatWorkers).map((w) => w.area))],
};
const TOMORROW = 1;
const HINT_MS = 1600;
/** Loading steps before the scene reports its own count: the three.js code, then its four assets. */
const LOAD_STEPS = 5;

/** A replayed moment as the scene draws it: area colours from the score, sun warmth from the sun WBGT. */
function toPlay(f: DayFrame): ScenePlay {
  return {
    areas: f.areas.map((a) => ({ zone: a.zone, score: a.score, tone: lvl(a.score), heat: a.score / 100, alarm: a.alarm, ...crewMinutes(a.wbgt) })),
    sun: f.sun,
    sunHeat: heatPart(f.sunWbgt) / 100,
  };
}

/** The proposal's Figure 2 as a live 3D scene: inputs fly into the engine, which re-scores the site and feeds the outputs. */
export function DataFlow({ feed, grid, advice }: { feed: SensorFeed; grid: Cell[][]; advice: Advice[] }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HeatScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [load, setLoad] = useState({ done: 0, total: LOAD_STEPS });
  const { site, series } = useSite();
  const { s } = useHse();
  const latest = useRef<SceneState | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const frame = useMemo(() => (hour === null ? null : frameAt(site, series, s.heatDay, hour)), [hour, site, series, s.heatDay]);
  const replay = useRef<ScenePlay | null>(null);

  const state = useMemo<SceneState>(() => {
    const peak = peakHour(site, TOMORROW);
    const sensors = wbgtSensors.map((s) => {
      const value = feed.latest[s.id];
      return { id: s.id, area: s.area, value, tone: value === undefined ? ('off' as const) : workRest(value).tone, heat: value === undefined ? 0 : heatPart(value) / 100 };
    });
    return {
      // Each column shows the area's worst score still ahead on the chosen day.
      areas: grid.map((row) => {
        const ahead = row.filter((c) => c.time !== 'past');
        const score = Math.max(...(ahead.length ? ahead : row).map((c) => c.score));
        // Crews follow the band of the heat right now (hottest sensor, else this hour's forecast), not the day's worst.
        return { zone: row[0].area.zone, score, tone: lvl(score), heat: score / 100, ...crewMinutes(areaNow(row[0].area, feed.latest, site)) };
      }),
      sensors,
      tick: feed.at,
      forecast: `${fmtWbgt(forecastWbgt(site, peak))} °C · ${fmtHour(peak)}`,
      forecastHeat: heatPart(forecastWbgt(site, peak)) / 100,
      jobs: advice.length,
      alarm: sensors.some((s) => s.tone === 'act'),
    };
  }, [feed.latest, feed.at, grid, advice.length, site]);

  // Start the 3D only when the card nears the viewport, so three.js and 5 MB of models stay off the first load.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let alive = true;
    const start = (): void => {
      import('./scene/scene')
        .then(({ createHeatScene }) => {
          if (!alive || !host.current) return;
          setLoad((l) => ({ ...l, done: 1 }));
          scene.current = createHeatScene(host.current, LAYOUT, {
            onReady: () => { if (alive) setReady(true); },
            // +1 for the code step already done.
            onProgress: (done, total) => { if (alive) setLoad({ done: done + 1, total: total + 1 }); },
            onWheelHint: () => {
              setHint(true);
              clearTimeout(hintTimer.current);
              hintTimer.current = setTimeout(() => setHint(false), HINT_MS);
            },
          });
          if (latest.current) scene.current.update(latest.current);
          if (replay.current) scene.current.play(replay.current);
        })
        .catch((err: unknown) => {
          console.error('[heat scene] could not start 3D view:', err);
          if (alive) setFailed(true);
        });
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => { alive = false; io.disconnect(); clearTimeout(hintTimer.current); scene.current?.dispose(); scene.current = null; };
  }, []);

  useEffect(() => {
    replay.current = frame ? toPlay(frame) : null;
    scene.current?.play(replay.current);
  }, [frame]);

  // Push every new state into the scene; it decides whether to animate a fresh reading.
  useEffect(() => {
    latest.current = state;
    scene.current?.update(state);
  }, [state]);

  const act = (a: ViewAction): void => { scene.current?.[a](); };
  const [tone, text] = FEED[feed.status];
  return (
    <Card tour="heat-flow" title="How HeatShield works" sub="Drag to turn · Ctrl + scroll or pinch to zoom · double-click to focus">
      {failed ? (
        <p className={meta}>3D view is not available in this browser. The map and briefing below show the same scores.</p>
      ) : (
        <div
          ref={host}
          role="region"
          aria-label={`Data flow: ${wbgtSensors.length} WBGT sensors, the weather forecast and IonHSE registers feed the heat-risk engine, which scores ${areas.length} areas and drives the briefing, alarm and Ask.`}
          className="relative h-[460px] cursor-grab overflow-hidden rounded-md bg-sunk active:cursor-grabbing max-compact:h-[320px]"
        >
          {/* Opaque until the lighting and models are in: a half-lit scene looks broken. */}
          {ready ? <SceneControls onAction={act} hint={hint} /> : <SceneLoader done={load.done} total={load.total} />}
        </div>
      )}
      {ready && !failed ? (
        <DayPlayer hour={hour} playing={playing} frame={frame} dayName={DAY_NAMES[s.heatDay]} onHour={setHour} onPlaying={setPlaying} />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-[13px] tabular-nums">
          <Dot tone={tone} className={feed.status === 'live' ? 'animate-pulse' : ''} />{text}{feed.at ? ` · ${feed.at}` : ''}
        </span>
        <Legend><span><Sq tone="act" />Act 70+</span><span><Sq tone="watch" />Watch 40–69</span><span><Sq tone="low" />Low</span></Legend>
      </div>
    </Card>
  );
}
