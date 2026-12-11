'use client';

import { Pause, Play, Radio } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { fmtClock } from '@/lib/heat/dates';
import { DAY_HOURS, type DayFrame } from '@/lib/heat/day-frames';
import { fmtWbgt } from '@/lib/heat/wbgt';
import { btn, Chip, cx, lvl, meta } from '../../ui';

/** A whole day plays in this many seconds: slow enough to follow the sun, short enough to watch to the end. */
const PLAY_SECONDS = 18;
const STEP_HOURS = 0.25;
const HOURS_PER_MS = DAY_HOURS / (PLAY_SECONDS * 1000);
const TICKS = [0, 6, 12, 18, 24] as const;

/**
 * "Play the day" under the 3D view: Play runs the forecast day hour by hour in the scene, the slider scrubs to any
 * moment, Live returns to the sensors. `hour` is null while the scene shows live data.
 */
export function DayPlayer({ hour, playing, frame, dayName, onHour, onPlaying }: {
  hour: number | null; playing: boolean; frame: DayFrame | null; dayName: string;
  onHour: (h: number | null) => void; onPlaying: (p: boolean) => void;
}) {
  // The loop reads the latest hour through a ref, so it never restarts on every frame.
  const at = useRef(hour ?? 0);
  useEffect(() => { at.current = hour ?? 0; }, [hour]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0, prev = performance.now();
    const step = (now: number): void => {
      const next = at.current + (now - prev) * HOURS_PER_MS;
      prev = now;
      if (next >= DAY_HOURS - STEP_HOURS) { onHour(DAY_HOURS - STEP_HOURS); onPlaying(false); return; }
      onHour(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, onHour, onPlaying]);

  const toggle = (): void => {
    // Playing again from the end starts the day over.
    if (!playing && (hour === null || hour >= DAY_HOURS - STEP_HOURS)) onHour(0);
    onPlaying(!playing);
  };
  const hottest = frame?.areas.reduce((m, a) => (a.wbgt > m.wbgt ? a : m));
  const alarms = frame?.areas.filter((a) => a.alarm).length ?? 0;

  return (
    <div className="flex flex-col gap-2.5 rounded-md bg-sunk px-4 py-3" role="group" aria-label="Play the day">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={toggle} className={cx(btn('dark', 'sm'), 'gap-1.5')} aria-pressed={playing}>
          {playing ? <Pause aria-hidden="true" className="size-3.5" strokeWidth={2} /> : <Play aria-hidden="true" className="size-3.5" strokeWidth={2} />}
          {playing ? 'Pause' : `Play ${dayName.toLowerCase()}`}
        </button>
        <span className="text-[22px] leading-none font-light tabular-nums" aria-live="off">{hour === null ? 'Live' : fmtClock(hour)}</span>
        {hottest ? (
          <span className={cx(meta, 'min-w-0 flex-1 truncate')}>
            Hottest <b className="font-medium text-ink">{hottest.zone}</b> {fmtWbgt(hottest.wbgt)} °C
          </span>
        ) : <span className={cx(meta, 'flex-1')}>Replay the forecast hour by hour: sun, heat and scores.</span>}
        {frame ? <Chip tone={alarms ? 'act' : lvl(Math.max(...frame.areas.map((a) => a.score)))}>{alarms ? `${alarms} over alarm line` : 'No alarms'}</Chip> : null}
        {hour !== null ? (
          <button type="button" onClick={() => { onPlaying(false); onHour(null); }} className={cx(btn('light', 'sm'), 'gap-1.5')}>
            <Radio aria-hidden="true" className="size-3.5" strokeWidth={2} />Live
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <input
          type="range"
          min={0}
          max={DAY_HOURS - STEP_HOURS}
          step={STEP_HOURS}
          value={hour ?? 0}
          onChange={(e) => { onPlaying(false); onHour(Number(e.target.value)); }}
          aria-label={`Time of day, ${dayName.toLowerCase()}`}
          aria-valuetext={hour === null ? 'Live' : fmtClock(hour)}
          className="h-1.5 w-full cursor-pointer accent-ink"
        />
        <div className="flex justify-between text-[11px] text-muted tabular-nums" aria-hidden="true">
          {TICKS.map((t) => <span key={t}>{t === DAY_HOURS ? '24:00' : fmtClock(t)}</span>)}
        </div>
      </div>
    </div>
  );
}
