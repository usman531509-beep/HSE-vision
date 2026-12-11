'use client';

/* "Needs attention now" at the top of the Overview: open camera incidents, camera alerts waiting in Triage and open
   heat alarms, read live from the camera and heat databases (ATTENTION_API). */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import { INCIDENT_STATUS } from '@/lib/camera/incidents';
import { eventDef } from '@/lib/camera/labels';
import { SEVERITY } from '@/lib/camera/triage';
import type { Incident } from '@/lib/camera/types';
import type { Alarm } from '@/lib/heat/alarms';
import { fmtWbgt } from '@/lib/heat/wbgt';
import { ATTENTION_API, isQuiet, type Attention } from '@/lib/overview';
import { hrefOf } from '@/lib/pages';
import { timeAgo } from '@/lib/time-ago';
import { useNow } from '../use-now';
import { Card, Chip, cx, Icon, link, meta, Num, tile } from '../ui';

/** Often enough that a new alarm shows within half a minute, without hammering the server. */
const POLL_MS = 30_000;
const itemRow = 'flex items-center gap-3 rounded-md px-2 py-2 transition-colors duration-150 ease-out hover:bg-paper';

type Load = { state: 'loading' } | { state: 'ready'; data: Attention } | { state: 'error'; message: string };

async function fetchAttention(signal: AbortSignal): Promise<Attention> {
  const res = await fetch(ATTENTION_API, { cache: 'no-store', signal });
  if (!res.ok) throw new Error('The latest alerts could not be loaded.');
  return (await res.json()) as Attention;
}

/** Polls ATTENTION_API; a failed poll keeps the last answer on screen and says so only if there is none yet. */
function useAttention(): { load: Load; retry: () => void } {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [round, setRound] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    fetchAttention(ctl.signal)
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        console.error('Overview: attention failed to load', err);
        setLoad((l) => (l.state === 'ready' ? l : { state: 'error', message: err instanceof Error ? err.message : String(err) }));
      });
    const t = setTimeout(() => setRound((n) => n + 1), POLL_MS);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [round]);
  return { load, retry: () => setRound((n) => n + 1) };
}

/** The boxed key frame, if the vision service has made one; sample videos and old events have none, so it hides. */
function Thumb({ incident: i }: { incident: Incident }) {
  const [shown, setShown] = useState(true);
  if (!shown) return <span className="grid h-10 w-16 flex-none place-items-center rounded-[6px] bg-paper text-muted"><Icon name="camera" className="size-4" /></span>;
  return (
    <img
      src={cameraApi.evidenceUrl(i.videoId, i.eventId, 'frame')}
      alt={`Camera still: ${i.title}`}
      className="h-10 w-16 flex-none rounded-[6px] bg-cam object-cover"
      loading="lazy"
      onError={() => setShown(false)}
    />
  );
}

function Column({ title, count, href, more, children }: { title: string; count: number; href: string; more: string; children: React.ReactNode }) {
  return (
    <div className={cx(tile, 'flex min-w-0 flex-col gap-2')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium">{title}</span>
        <Num value={count} className="text-[22px]" />
      </div>
      {children}
      <Link className={cx(link, 'mt-auto self-start')} href={href}>{more}</Link>
    </div>
  );
}

function IncidentRow({ incident: i, now }: { incident: Incident; now: number }) {
  const sev = SEVERITY[i.severity];
  return (
    <Link href={hrefOf('incidents')} className={itemRow}>
      <Thumb incident={i} />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[13px] font-medium">{eventDef(i.type).label}</b>
        <span className={cx(meta, 'block truncate')}>{i.area || i.cameraId} · {timeAgo(i.occurredAt, now)} · {INCIDENT_STATUS[i.status].label}</span>
      </span>
      <Chip tone={sev.tone}>{sev.label}</Chip>
    </Link>
  );
}

function AlarmRow({ alarm: a, now }: { alarm: Alarm; now: number }) {
  return (
    <Link href={hrefOf('heat')} className={itemRow}>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[13px] font-medium">{a.area}</b>
        <span className={cx(meta, 'block truncate')}>Up to {fmtWbgt(a.peak)} °C WBGT · {timeAgo(a.openedAt, now)}</span>
      </span>
      {a.ackedAt ? <Chip tone="watch">Acknowledged</Chip> : <Chip tone="act">Not acknowledged</Chip>}
    </Link>
  );
}

function Board({ data }: { data: Attention }) {
  const now = useNow(POLL_MS);
  if (isQuiet(data)) {
    return (
      <p className="flex items-center gap-2 text-[13.5px]">
        <span className="text-low"><Icon name="check" className="size-5" /></span>
        Nothing open. Cameras and heat sensors are quiet.
      </p>
    );
  }
  const moreIncidents = data.openIncidents - data.incidents.length;
  return (
    <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)] gap-4 max-xl:grid-cols-2 max-compact:grid-cols-1">
      <Column title="Open incidents" count={data.openIncidents} href={hrefOf('incidents')} more={moreIncidents > 0 ? `See all ${data.openIncidents} incidents` : 'Go to Incidents'}>
        {data.incidents.length
          ? <div className="flex flex-col">{data.incidents.map((i) => <IncidentRow key={i.id} incident={i} now={now} />)}</div>
          : <p className={meta}>No open incidents.</p>}
      </Column>
      <Column title="Waiting in Triage" count={data.triage} href={hrefOf('triage')} more="Go to Triage">
        <p className={meta}>
          {data.triage ? 'Camera alerts waiting for someone to check if they are real.' : 'Every camera alert has been checked.'}
        </p>
      </Column>
      <Column title="Heat alarms" count={data.heatAlarms.length} href={hrefOf('heat')} more="Go to Heat risk">
        {data.heatAlarms.length
          ? <div className="flex flex-col">{data.heatAlarms.map((a) => <AlarmRow key={a.id} alarm={a} now={now} />)}</div>
          : <p className={meta}>No heat alarms open.</p>}
      </Column>
    </div>
  );
}

export function NeedsAttention() {
  const { load, retry } = useAttention();
  return (
    <Card tour="attention" title="Needs attention now" sub="Live from your cameras and heat sensors.">
      {load.state === 'loading' ? <p className={meta}>Checking cameras and heat sensors…</p> : null}
      {load.state === 'error' ? (
        <p className="text-[13.5px] text-act-ink">{load.message} <button type="button" className={link} onClick={retry}>Try again</button></p>
      ) : null}
      {load.state === 'ready' ? <Board data={load.data} /> : null}
    </Card>
  );
}
