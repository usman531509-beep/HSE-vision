'use client';

/* The selected event in the triage console (FR-D2): key frame and clip, what was detected and where, the response
   timer, this camera's recent history of the same rule, and the reviewer's actions. */
import { EVENT_MERGE_WINDOW_S } from '@/lib/camera/constants';
import { eventDef, ruleOf } from '@/lib/camera/labels';
import { RULE_MODE } from '@/lib/camera/rule-modes';
import { dueAt, isOpen, PRIORITY_HISTORY_DAYS, priority, priorityFactors, raisedAt, SEVERITY, severityOf, SITE_RISK, timeLeft, type PriorityContext } from '@/lib/camera/triage';
import type { AlertMessage } from '@/lib/camera/alerts';
import type { CameraEvent, Video } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { AlertLine } from './alerts';
import { Card, Chip, cx, KV, meta } from '../../ui';
import { EventEvidence } from '@/components/camera/event-evidence';
import { EventNote } from '@/components/camera/event-note';
import { OtherViews } from '@/components/camera/other-views';
import { ReviewActions } from '@/components/camera/review-actions';
import { ShadowChip } from '@/components/camera/shadow-chip';

const HISTORY_DAYS = 7;
const clock = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function EventPanel({ event, now, videoOf, context, messages }: {
  event: CameraEvent; now: number; videoOf: (id: string) => Video | undefined; context: PriorityContext; messages: AlertMessage[];
}) {
  const { cameras, zones, events } = useCamera();
  const video = videoOf(event.videoId);
  const camera = cameras.find((c) => c.id === event.cameraId);
  const sev = SEVERITY[severityOf(event.type)];
  const at = raisedAt(event, video);
  const due = dueAt(event, video);
  const timer = timeLeft(due, now);
  // Site history: the same rule on the same camera in the last week, this event excluded.
  const since = now - HISTORY_DAYS * 86_400_000;
  const history = events.filter((e) => e.id !== event.id && e.cameraId === event.cameraId && e.type === event.type && raisedAt(e, videoOf(e.videoId)) >= since);
  const accepted = history.filter((e) => e.review === 'confirmed').length;
  const f = priorityFactors(event, context);

  return (
    <Card title={eventDef(event.type).label} sub={`${event.cameraId} · ${camera?.name ?? ''}${camera?.area ? ` · ${camera.area}` : ''}`} extra={<span className="flex gap-3">{event.shadow ? <ShadowChip /> : null}<Chip tone={sev.tone}>{sev.label}</Chip></span>}>
      <div className="flex flex-col gap-4">
        {video ? <EventEvidence event={event} video={video} /> : null}
        <div>
          <KV k="Happened" v={clock(at)} />
          <KV k="Respond by" v={event.shadow ? 'No timer: this rule runs in shadow mode' : isOpen(event) ? <span className={cx(timer.late && 'text-act-ink')}>{clock(due)} · {timer.text}</span> : `${clock(due)} · decided`} />
          <AlertLine event={event} video={video} now={now} messages={messages} />
          <KV k="Rule" v={ruleOf(event, zones)} />
          {event.detectedType ? <KV k="Detected as" v={eventDef(event.detectedType).label} /> : null}
          <KV k="Confidence" v={event.confidence.toFixed(2)} />
          <KV k="Priority" v={priority(event, context).toFixed(1)} />
          <p className={cx(meta, 'py-1.5')}>
            Severity {f.severity} × confidence {f.confidence.toFixed(2)} × repeats {f.repeats.toFixed(2)} × site risk {f.siteRisk} ({SITE_RISK[context.siteRisk].label.toLowerCase()})
            {' '}× history {f.history.toFixed(1)} ({context.acceptedBefore} accepted in the {PRIORITY_HISTORY_DAYS} days before)
          </p>
          {event.repeats > 1 ? <KV k="Seen" v={`${event.repeats} times within ${EVENT_MERGE_WINDOW_S / 60} min`} /> : null}
          <KV k={`This camera, last ${HISTORY_DAYS} days`} v={history.length ? `${history.length} more · ${accepted} accepted` : 'First one'} />
          <EventNote event={event} />
          {video ? <OtherViews event={event} video={video} /> : null}
        </div>
        {event.shadow ? <p className={meta}>{RULE_MODE.shadow.explain} Decisions still count towards the rule&apos;s precision and training data.</p> : null}
        {eventDef(event.type).note ? <p className={meta}>{eventDef(event.type).note}</p> : null}
        <ReviewActions event={event} />
      </div>
    </Card>
  );
}
