'use client';

/* Camera alert messages on the Triage page: who has been told about an event and who is next, and where messages
   go. Polling also moves the ladder on, server side, when no new clip arrives. */
import { useEffect, useState } from 'react';
import { ALERTS_API, ALERTS_POLL_MS, nextStep, shortRole, silentReason, type AlertMessage, type AlertsList } from '@/lib/camera/alerts';
import type { CameraEvent, Video } from '@/lib/camera/types';
import { useAlarms } from '../../alarms';
import { KV, meta } from '../../ui';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Messages sent so far; null until the first answer. A failed poll keeps the last answer and says so once. */
export function useCameraAlerts(): { list: AlertsList | null; failed: boolean } {
  const [list, setList] = useState<AlertsList | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const res = await fetch(ALERTS_API, { cache: 'no-store' });
        if (!res.ok) throw new Error(`alerts answered ${res.status}`);
        const body = (await res.json()) as AlertsList;
        if (live) { setList(body); setFailed(false); }
      } catch (err) {
        console.error('[triage] could not load alert messages:', err);
        if (live) setFailed(true);
      }
    };
    void load();
    const timer = setInterval(load, ALERTS_POLL_MS);
    return () => { live = false; clearInterval(timer); };
  }, []);
  return { list, failed };
}

/** One line under the page head: where messages go. */
export function AlertsChannelNote({ list, failed }: { list: AlertsList | null; failed: boolean }) {
  const { playExample } = useAlarms();
  if (failed) return <p className={meta}>Could not check who has been told just now. Trying again shortly.</p>;
  if (!list) return null;
  return (
    <p className={meta}>
      {list.channel === 'webhook'
        ? 'Live camera alerts pop up here and go to your team chat: the supervisor first, then the HSE officer and plant manager if nobody decides in time.'
        : 'Live camera alerts pop up here. Chat messages are not set up yet: ask your admin to add a chat link (ALERT_WEBHOOK).'}{' '}
      <button type="button" className="font-medium text-ink underline underline-offset-2 hover:bg-sunk" onClick={playExample}>See an example</button>
    </p>
  );
}

function told(m: AlertMessage): string {
  const who = shortRole(m.role);
  const at = clock(Date.parse(m.sentAt));
  if (m.status === 'failed') return `${who}: message failed at ${at}`;
  if (m.status === 'logged') return `${who} not told at ${at} (chat not set up)`;
  return `${who} ${at}`;
}

/** What came of this event's alarm, always shown so a quiet row is never mistaken for a fault:
    "Told: Supervisor 10:42 · HSE officer 10:57" with who is next, or why nobody was messaged. */
export function AlertLine({ event, video, now, messages }: { event: CameraEvent; video: Video | undefined; now: number; messages: AlertMessage[] }) {
  const next = nextStep(event, video, now);
  const silent = messages.length ? undefined : silentReason(event, video, now);
  const after = messages.length && event.review !== 'needs_review' ? 'Stopped: a decision was made.'
    : next ? `Next: ${next.short} at ${clock(next.at)} if nobody decides.`
    : messages.length ? (messages.some((m) => m.status === 'sent') ? 'Everyone on the list has been told.' : 'Nobody was reached: add a chat link to send these.') : undefined;
  return (
    <KV
      k="Alarm"
      v={
        <span className="flex flex-col items-end text-right">
          {messages.length ? <span>Told: {messages.map(told).join(' · ')}</span>
            : silent ? <span className={meta}>{silent}</span>
            : <span>Telling the supervisor now…</span>}
          {after ? <span className={meta}>{after}</span> : null}
        </span>
      }
    />
  );
}
