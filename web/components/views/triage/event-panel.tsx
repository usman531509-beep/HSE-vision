'use client';

/* The selected event in the triage console (FR-D2): key frame and clip, what was detected and where, the response
   timer, this camera's recent history of the same rule, and the reviewer's actions. */
import { EVENT_MERGE_WINDOW_S } from '@/lib/camera/constants';
import { EVENT, isSop, ruleOf } from '@/lib/camera/labels';
import { RULE_MODE } from '@/lib/camera/rule-modes';
import { dueAt, isOpen, priority, raisedAt, SEVERITY, SEVERITY_OF, timeLeft } from '@/lib/camera/triage';
import type { CameraEvent, Video } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { Card, Chip, cx, KV, meta } from '../../ui';
import { EventEvidence } from '@/components/camera/event-evidence';
import { ReviewActions } from '@/components/camera/review-actions';
import { ShadowChip } from '@/components/camera/shadow-chip';

const HISTORY_DAYS = 7;
const clock = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function EventPanel({ event, now, videoOf }: { event: CameraEvent; now: number; videoOf: (id: string) => Video | undefined }) {
  const { cameras, zones, events } = useCamera();
  const video = videoOf(event.videoId);
  const camera = cameras.find((c) => c.id === event.cameraId);
  const sev = SEVERITY[SEVERITY_OF[event.type]];
  const at = raisedAt(event, video);
  const due = dueAt(event, video);
  const timer = timeLeft(due, now);
  // Site history: the same rule on the same camera in the last week, this event excluded.
  const since = now - HISTORY_DAYS * 86_400_000;
  const history = events.filter((e) => e.id !== event.id && e.cameraId === event.cameraId && e.type === event.type && raisedAt(e, videoOf(e.videoId)) >= since);
  const accepted = history.filter((e) => e.review === 'confirmed').length;

  return (
    <Card title={EVENT[event.type].label} sub={`${event.cameraId} · ${camera?.name ?? ''}${camera?.area ? ` · ${camera.area}` : ''}`} extra={<span className="flex gap-3">{event.shadow ? <ShadowChip /> : null}<Chip tone={sev.tone}>{sev.label}</Chip></span>}>
      <div className="flex flex-col gap-4">
        {video ? <EventEvidence event={event} video={video} /> : null}
        <div>
          <KV k="Happened" v={clock(at)} />
          <KV k="Respond by" v={event.shadow ? 'No timer: this rule runs in shadow mode' : isOpen(event) ? <span className={cx(timer.late && 'text-act-ink')}>{clock(due)} · {timer.text}</span> : `${clock(due)} · decided`} />
          <KV k="Rule" v={ruleOf(event, zones)} />
          {event.detectedType ? <KV k="Detected as" v={EVENT[event.detectedType].label} /> : null}
          <KV k="Confidence" v={event.confidence.toFixed(2)} />
          <KV k="Priority" v={`${priority(event).toFixed(1)} (severity × confidence × repeats)`} />
          {event.repeats > 1 ? <KV k="Seen" v={`${event.repeats} times within ${EVENT_MERGE_WINDOW_S / 60} min`} /> : null}
          <KV k={`This camera, last ${HISTORY_DAYS} days`} v={history.length ? `${history.length} more · ${accepted} accepted` : 'First one'} />
          <KV k="What happened" v={event.description} />
        </div>
        {event.shadow ? <p className={meta}>{RULE_MODE.shadow.explain} Decisions still count towards the rule&apos;s precision and training data.</p> : null}
        {isSop(event.type) ? <p className={meta}>Station SOP rules are proposed, not the official station SOP. Check the evidence before acting.</p> : null}
        <ReviewActions event={event} />
      </div>
    </Card>
  );
}
