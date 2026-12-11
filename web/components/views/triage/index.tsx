'use client';

/* The triage console (FR-D1 to D4): every camera event in one queue, the least time left first, filterable by camera,
   use case, severity and status, with the selected event beside it to decide on. Shadow-mode events (FR-C4) are in the
   queue, tagged, after the live ones, without a timer. A link can open one event: /camera/triage?event=<id>. */
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { eventDef, REVIEW } from '@/lib/camera/labels';
import { dueAt, isOpen, needsResponse, priority, priorityContexts, queueOrder, SEVERITIES, SEVERITY, severityOf, type Severity } from '@/lib/camera/triage';
import type { EventType, Review } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { BigStat } from '../../figures';
import { Chip, Filters, PageHead } from '../../ui';
import { Select } from '../../select';
import { AlertsChannelNote, useCameraAlerts } from './alerts';
import { EventPanel } from './event-panel';
import { QueueCard } from './queue';
import { TrainingExportCard } from './training-export';

const TICK_MS = 15_000;   // response timers move in minutes; a quarter-minute tick is plenty

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

type StatusFilter = 'open' | 'all' | Exclude<Review, 'needs_review'>;
const STATUS_FILTERS: [StatusFilter, string][] = [
  ['open', 'To review'], ['all', 'All'], ['escalated', REVIEW.escalated.label], ['confirmed', REVIEW.confirmed.label],
  ['false_alarm', REVIEW.false_alarm.label], ['merged', REVIEW.merged.label],
];
const ALL = '';

export function TriageView() {
  const { events, videos, cameras } = useCamera();
  const now = useNow();
  const alerts = useCameraAlerts();
  // Opened from an incident: show that event whatever its status.
  const linked = useSearchParams().get('event');
  const [status, setStatus] = useState<StatusFilter>(linked ? 'all' : 'open');
  const [severity, setSeverity] = useState<Severity | 'any'>('any');
  const [cameraId, setCameraId] = useState(ALL);
  const [type, setType] = useState<EventType | typeof ALL>(ALL);
  const [picked, setPicked] = useState<string | null>(linked);

  const videoOf = useMemo(() => {
    const byId = new Map(videos.map((v) => [v.id, v]));
    return (id: string) => byId.get(id);
  }, [videos]);

  // Built from every event, so a filter never changes an event's history factor.
  const contextOf = useMemo(() => priorityContexts(events, cameras, videoOf), [events, cameras, videoOf]);
  const queue = useMemo(() => queueOrder(events.filter((e) =>
    (status === 'all' || (status === 'open' ? isOpen(e) : e.review === status))
    && (severity === 'any' || severityOf(e.type) === severity)
    && (!cameraId || e.cameraId === cameraId)
    && (!type || e.type === type)), videoOf, (e) => priority(e, contextOf(e))), [events, status, severity, cameraId, type, videoOf, contextOf]);

  const open = events.filter(isOpen);
  const late = events.filter((e) => needsResponse(e) && dueAt(e, videoOf(e.videoId)) < now).length;
  const escalated = events.filter((e) => e.review === 'escalated').length;
  const selected = queue.find((e) => e.id === picked) ?? queue[0] ?? null;
  const types = [...new Set(events.map((e) => e.type))];

  return (
    <>
      <PageHead
        title="Triage"
        desc="Every camera event in one queue, the least time left first. Decide on each: accept, reject with a reason, escalate, merge or reclassify."
        aside={
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <BigStat value={open.length} label="To review" badge={<Chip tone={open.length ? 'watch' : 'low'}>{open.length ? 'Open' : 'All done'}</Chip>} />
            <BigStat value={late} label="Past response time" badge={<Chip tone={late ? 'act' : 'low'}>{late ? 'Late' : 'On time'}</Chip>} />
            <BigStat value={escalated} label="Escalated" badge={<Chip tone={escalated ? 'act' : 'off'}>Handed up</Chip>} />
          </div>
        }
      />
      <div className="mb-3"><AlertsChannelNote list={alerts.list} failed={alerts.failed} /></div>
      <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <Filters label="Status" options={STATUS_FILTERS} value={status} onChange={setStatus} />
        <Filters label="Severity" options={[['any', 'Any severity'], ...SEVERITIES.map((s): [Severity, string] => [s, SEVERITY[s].label])]} value={severity} onChange={setSeverity} />
        <Select
          label="Camera" size="sm" className="min-w-55" value={cameraId} onChange={setCameraId}
          options={[[ALL, 'All cameras'], ...cameras.map((c) => [c.id, `${c.id} · ${c.name}`] as const)]}
        />
        <Select
          label="Use case" size="sm" className="min-w-55" value={type} onChange={setType}
          options={[[ALL, 'All use cases'], ...types.map((t) => [t, eventDef(t).label] as const)]}
        />
      </div>
      {/* The queue fills the height of the row and scrolls inside it, so it lines up with the event beside it however long
          the queue is; the row is at least 620px tall, so a short event does not squeeze the queue. */}
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4 max-nav:grid-cols-1">
        <div className="relative min-h-[620px] max-nav:min-h-0">
          <QueueCard
            key={`${status}-${severity}-${cameraId}-${type}`} className="absolute inset-0 max-nav:static max-nav:max-h-[70vh]"
            queue={queue} selectedId={selected?.id ?? null} onPick={setPicked} now={now} videoOf={videoOf} contextOf={contextOf}
          />
        </div>
        {selected ? <div className="self-start"><EventPanel key={selected.id} event={selected} now={now} videoOf={videoOf} context={contextOf(selected)} messages={alerts.list?.messages[selected.id] ?? []} /></div> : null}
      </div>
      <div className="mt-4"><TrainingExportCard /></div>
    </>
  );
}
