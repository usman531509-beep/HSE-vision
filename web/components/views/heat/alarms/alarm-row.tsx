'use client';

import { useState } from 'react';
import { ESCALATION, type Alarm } from '@/lib/heat/alarms';
import { siteTime } from '@/lib/heat/site';
import { fmtWbgt } from '@/lib/heat/wbgt';
import { btn, Chip, cx, Dot, field, meta } from '../../../ui';

const MIN_MS = 60_000;

/** The ladder as three steps: reached steps are filled, the next one is outlined. */
function Ladder({ a }: { a: Alarm }) {
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Escalation">
      {ESCALATION.map((e) => {
        const sent = a.notifications.find((n) => n.level === e.level);
        const reached = e.level <= a.level;
        return (
          <li
            key={e.level}
            title={sent ? `${e.role}: ${sent.status} at ${siteTime(sent.sentAt)}${sent.error ? ` (${sent.error})` : ''}` : `${e.role}, after ${e.afterMs / MIN_MS} min without acknowledgement`}
            className={cx('rounded-full px-2.5 py-0.5 text-[11.5px]', reached ? 'bg-act-bg text-act-ink' : 'text-muted ring-1 ring-line')}
          >
            {e.role}{e.afterMs ? ` · ${e.afterMs / MIN_MS}m` : ''}{sent?.status === 'failed' ? ' · failed' : ''}
          </li>
        );
      })}
    </ol>
  );
}

/** One alarm: where and how hot, how long it has been open, how far it has escalated, and acknowledge. */
export function AlarmRow({ a, now, onAck }: { a: Alarm; now: number; onAck: (id: number, by: string) => Promise<void> }) {
  const [by, setBy] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = !a.clearedAt;
  const minutes = Math.max(0, Math.floor(((a.clearedAt ? Date.parse(a.clearedAt) : now) - Date.parse(a.openedAt)) / MIN_MS));

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onAck(a.id, by.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not acknowledged. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-2.5 border-t border-line py-3.5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Dot tone={open ? 'act' : 'off'} className={open && !a.ackedAt ? 'animate-pulse' : ''} />
        <b className="text-[14px] font-medium">{a.area}</b>
        <span className={meta}>{a.sensor} · peak {fmtWbgt(a.peak)} °C</span>
        <span className="ml-auto">
          {open ? <Chip tone="act">Open {minutes} min</Chip> : <Chip tone="off">Cleared after {minutes} min</Chip>}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 pl-5">
        <Ladder a={a} />
        <span className={meta}>Opened {siteTime(a.openedAt)}{a.ackedAt ? ` · acknowledged by ${a.ackedBy} at ${siteTime(a.ackedAt)}` : ''}</span>
      </div>
      {open && !a.ackedAt ? (
        <form onSubmit={(e) => void submit(e)} className="flex flex-wrap items-center gap-2 pl-5">
          <label className="sr-only" htmlFor={`ack-${a.id}`}>Your name</label>
          <input id={`ack-${a.id}`} value={by} onChange={(e) => setBy(e.target.value)} placeholder="Your name" maxLength={60} className={cx(field, 'h-9 max-w-[220px]')} />
          <button type="submit" className={btn('dark', 'sm')} disabled={busy || !by.trim()}>{busy ? 'Saving…' : 'Acknowledge'}</button>
          {error ? <span role="alert" className="text-[12.5px] text-act-ink">{error}</span> : null}
        </form>
      ) : null}
    </li>
  );
}
