'use client';

/* The triage queue (FR-D1): one row per event with its response timer, severity, use case, camera and priority. */
import { eventDef, REVIEW } from '@/lib/camera/labels';
import { dueAt, isOpen, needsResponse, priority, SEVERITY, severityOf, timeLeft, type PriorityContext } from '@/lib/camera/triage';
import type { CameraEvent, Video } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { Card, Chip, cx, meta, rowBase, rowBtn } from '../../ui';
import { ShadowChip } from '@/components/camera/shadow-chip';

const shown = 100;   // the queue is sorted by urgency, so the first hundred are the ones that matter

export function QueueCard({ queue, selectedId, onPick, now, videoOf, contextOf }: {
  queue: CameraEvent[]; selectedId: string | null; onPick: (id: string) => void; now: number; videoOf: (id: string) => Video | undefined;
  contextOf: (e: CameraEvent) => PriorityContext;
}) {
  const { cameras } = useCamera();
  const nameOf = (id: string) => cameras.find((c) => c.id === id)?.name ?? id;
  return (
    <Card title="Queue" sub={`${queue.length} ${queue.length === 1 ? 'event' : 'events'}${queue.length > shown ? `, first ${shown} shown` : ''}`}>
      {queue.length ? (
        <ul className="flex flex-col">
          {queue.slice(0, shown).map((e) => {
            const sev = SEVERITY[severityOf(e.type)];
            const timer = timeLeft(dueAt(e, videoOf(e.videoId)), now);
            return (
              <li key={e.id} className="border-t border-line first:border-t-0">
                <button type="button" aria-pressed={e.id === selectedId} onClick={() => onPick(e.id)} className={cx('grid grid-cols-[minmax(0,1fr)_auto]', rowBase, rowBtn, 'border-t-0')}>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <Chip tone={sev.tone}>{sev.label}</Chip>
                      <b className="truncate text-[13.5px] font-medium">{eventDef(e.type).label}</b>
                      {e.shadow ? <ShadowChip /> : null}
                    </span>
                    <span className={cx(meta, 'mt-0.5 block truncate')}>
                      {e.cameraId} · {nameOf(e.cameraId)} · priority {priority(e, contextOf(e)).toFixed(1)}{e.repeats > 1 ? ` · seen ${e.repeats}×` : ''}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1 text-right">
                    {needsResponse(e)
                      ? <span className={cx('text-[12.5px] font-medium tabular-nums', timer.late ? 'text-act-ink' : 'text-ink-2')}>{timer.text}</span>
                      : isOpen(e) ? <span className={cx(meta, 'tabular-nums')}>No timer</span>
                      : <Chip tone={REVIEW[e.review].tone}>{REVIEW[e.review].label}</Chip>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className={meta}>No events match these filters.</p>}
    </Card>
  );
}
