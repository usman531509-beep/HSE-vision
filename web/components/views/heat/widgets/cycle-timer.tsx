'use client';

import { useState } from 'react';
import type { WorkRest } from '@/lib/heat/wbgt';
import { useNow } from '../../../use-now';
import { btn, cx, meta, TEXT } from '../../../ui';

const MIN_MS = 60_000;
const HOUR_MIN = 60;
const pad = (n: number): string => String(n).padStart(2, '0');
const mmss = (ms: number): string => `${pad(Math.floor(ms / MIN_MS))}:${pad(Math.floor((ms % MIN_MS) / 1000))}`;

/**
 * A work-rest cycle timer for the crew lead: started at the beginning of a work spell, it counts down the work
 * minutes, then the rest in shade, hour after hour. It always follows the current band, so if the heat rises
 * mid-cycle the remaining work time shrinks at once instead of waiting for the next hour.
 */
export function CycleTimer({ band }: { band: WorkRest }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const now = useNow(1000);

  if (band.work >= HOUR_MIN) return <p className={meta}>Continuous work is allowed at this reading; no cycle needed.</p>;
  if (band.work <= 0) return <p className={cx('text-[13px] font-medium', TEXT.act)}>Stop non-essential work. No cycle applies.</p>;

  const toggle = (): void => setStartedAt((s) => (s === null ? Date.now() : null));
  if (startedAt === null) {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className={meta}>Start when the crew begins a work spell.</span>
        <button type="button" className={btn('dark', 'sm')} onClick={toggle}>Start {band.short} cycle</button>
      </div>
    );
  }

  const intoHour = (now - startedAt) % (HOUR_MIN * MIN_MS);
  const workMs = band.work * MIN_MS;
  const working = intoHour < workMs;
  const left = working ? workMs - intoHour : HOUR_MIN * MIN_MS - intoHour;
  const cycle = Math.floor((now - startedAt) / (HOUR_MIN * MIN_MS)) + 1;

  return (
    <div className="flex items-center justify-between gap-3" role="timer" aria-live="off">
      <span className="flex items-baseline gap-2">
        <b className={cx('text-[13.5px] font-medium', working ? TEXT[band.tone] : 'text-ink')}>{working ? 'Work' : 'Rest in shade'}</b>
        <span className="text-[22px] font-light tabular-nums">{mmss(left)}</span>
        <span className={meta}>left · cycle {cycle}</span>
      </span>
      <button type="button" className={btn('light', 'sm')} onClick={toggle}>Stop</button>
    </div>
  );
}
