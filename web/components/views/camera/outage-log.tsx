'use client';

/* FR-A3 on a live camera: whether it is down right now, and its connection log (each time it stopped sending
   pictures), loaded from the vision service when opened. */
import { useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import type { Outage } from '@/lib/camera/types';
import { cx, link, meta } from '../../ui';

const clock = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const span = (s: number) => (s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

export function OutageLog({ cameraId, downSince, lastDay }: { cameraId: string; downSince: string | null; lastDay: number }) {
  const [rows, setRows] = useState<Outage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (): Promise<void> => {
    setError(null);
    try {
      setRows(await cameraApi.outages(cameraId));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      {downSince ? <span className={cx(meta, 'text-act')} role="status">Down since {clock(downSince)}</span> : null}
      <details onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) void load(); }}>
        <summary className={cx(link, 'cursor-pointer text-[12.5px]')}>
          Connection log · {lastDay} {lastDay === 1 ? 'outage' : 'outages'} in the last day
        </summary>
        {error ? <p className={cx(meta, 'mt-1 text-act')}>{error}</p>
          : !rows ? <p className={cx(meta, 'mt-1')}>Loading…</p>
            : !rows.length ? <p className={cx(meta, 'mt-1')}>No outages recorded.</p>
              : (
                <ul className="mt-1 flex flex-col">
                  {rows.slice(0, 10).map((r) => (
                    <li key={r.start} className="flex items-baseline justify-between gap-3 py-0.5 text-[12.5px]">
                      <span className="min-w-0 truncate" title={r.reason}>{clock(r.start)} · <span className="text-muted">{r.reason}</span></span>
                      <span className="flex-none text-muted tabular-nums">{span(r.seconds)}</span>
                    </li>
                  ))}
                </ul>
              )}
      </details>
    </div>
  );
}
