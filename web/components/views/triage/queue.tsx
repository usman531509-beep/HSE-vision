'use client';

/* The triage queue (FR-D1): one row per event with its response timer, severity, use case, camera and priority.
   It scrolls inside its card, and draws rows a page at a time as the end comes into view: a busy site can have
   thousands of events, and the most urgent are at the top. */
import { useEffect, useRef, useState } from 'react';
import { eventDef, REVIEW } from '@/lib/camera/labels';
import { dueAt, isOpen, needsResponse, priority, SEVERITY, severityOf, timeLeft, type PriorityContext } from '@/lib/camera/triage';
import type { CameraEvent, Video } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { btn, Card, Chip, cx, meta, rowBase, rowBtn } from '../../ui';
import { ShadowChip } from '@/components/camera/shadow-chip';

const PAGE = 30;

export function QueueCard({ queue, selectedId, onPick, now, videoOf, contextOf, className }: {
  queue: CameraEvent[]; selectedId: string | null; onPick: (id: string) => void; now: number; videoOf: (id: string) => Video | undefined;
  contextOf: (e: CameraEvent) => PriorityContext; className?: string;
}) {
  const { cameras } = useCamera();
  // Enough pages to include the event opened from a link. The page resets it by remounting when the filters change.
  const [count, setCount] = useState(() => Math.max(PAGE, Math.ceil((queue.findIndex((e) => e.id === selectedId) + 1) / PAGE) * PAGE));
  const list = useRef<HTMLUListElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const shown = queue.slice(0, count);
  const rest = queue.length - shown.length;
  const hasMore = rest > 0;

  useEffect(() => {
    const end = more.current;
    if (!end) return;
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((x) => x.isIntersecting)) setCount((n) => n + PAGE);
    }, { root: list.current, rootMargin: '200px' });
    seen.observe(end);
    return () => seen.disconnect();
  }, [hasMore]);

  const nameOf = (id: string) => cameras.find((c) => c.id === id)?.name ?? id;
  return (
    <Card title="Queue" sub={`${queue.length} ${queue.length === 1 ? 'event' : 'events'}, most urgent first`} className={className}>
      {queue.length ? (
        // Padding keeps the rows' focus rings inside the scroll area.
        <ul ref={list} className="-mx-1.5 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-1.5 pb-1" aria-label="Events, most urgent first">
          {shown.map((e) => {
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
          {hasMore ? (
            <li className="pt-3">
              <button ref={more} type="button" className={cx(btn('light', 'sm'), 'w-full')} onClick={() => setCount((n) => n + PAGE)}>
                Show {Math.min(PAGE, rest)} more of {rest}
              </button>
            </li>
          ) : null}
        </ul>
      ) : <p className={meta}>No events match these filters.</p>}
    </Card>
  );
}
