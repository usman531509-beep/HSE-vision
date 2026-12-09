'use client';

/* A reviewer's actions on one event (FR-D3): Accept, Reject with a reason, Escalate, Merge into another event of the
   same camera, Reclassify, and Undo. Used in the event detail under Recorded analysis and in the triage console. */
import { useState } from 'react';
import { fmtTime } from '@/lib/camera/geometry';
import { eventDef, EVENT_TYPES, REJECT_REASONS, REVIEW } from '@/lib/camera/labels';
import type { CameraEvent, EventType, ReviewRecord } from '@/lib/camera/types';
import { useCamera } from './state';
import { btn, Chip, link, meta } from '../ui';
import { Select } from '../select';


export function ReviewActions({ event }: { event: CameraEvent }) {
  const { review, events } = useCamera();
  const [mode, setMode] = useState<'none' | 'reject' | 'merge'>('none');
  const [reason, setReason] = useState<string>(REJECT_REASONS[0]);
  const detected = event.detectedType ?? event.type;
  const reclass = event.detectedType ? event.type : undefined;
  // Duplicates are merged into another event of the same camera that is not itself merged away.
  const targets = events.filter((e) => e.cameraId === event.cameraId && e.id !== event.id && e.review !== 'merged');
  const [into, setInto] = useState(targets[0]?.id ?? '');
  const decide = (rec: Omit<ReviewRecord, 'reclass'>) => { review(event.id, { ...rec, reclass }); setMode('none'); };

  return (
    <div className="flex flex-col gap-2.5">
      {event.review === 'needs_review' ? (
        mode === 'reject' ? (
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Why reject?" size="sm" className="min-w-50 flex-1" value={reason} onChange={setReason}
              options={REJECT_REASONS.map((r) => [r, r] as const)}
            />
            <button type="button" className={btn('dark', 'sm')} onClick={() => decide({ review: 'false_alarm', reason })}>Reject</button>
            <button type="button" className={btn('light', 'sm')} onClick={() => setMode('none')}>Cancel</button>
          </div>
        ) : mode === 'merge' ? (
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Same as which event?" size="sm" className="min-w-55 flex-1" value={into} onChange={setInto}
              options={targets.map((e) => [e.id, `${eventDef(e.type).label} · ${fmtTime(e.t)} · ${e.videoId}`] as const)}
            />
            <button type="button" className={btn('dark', 'sm')} disabled={!into} onClick={() => decide({ review: 'merged', mergedInto: into })}>Merge</button>
            <button type="button" className={btn('light', 'sm')} onClick={() => setMode('none')}>Cancel</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn('dark', 'sm')} onClick={() => decide({ review: 'confirmed' })}>Accept</button>
            <button type="button" className={btn('light', 'sm')} onClick={() => setMode('reject')}>Reject…</button>
            <button type="button" className={btn('light', 'sm')} onClick={() => decide({ review: 'escalated' })}>Escalate</button>
            <button type="button" className={btn('light', 'sm')} disabled={!targets.length} onClick={() => setMode('merge')}>Merge…</button>
          </div>
        )
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Chip tone={REVIEW[event.review].tone}>{REVIEW[event.review].label}</Chip>
          {event.reason ? <span className={meta}>{event.reason}</span> : null}
          {event.mergedInto ? <span className={meta}>into {event.mergedInto}</span> : null}
          <button type="button" className={link} onClick={() => review(event.id, { review: 'needs_review', reclass })}>Undo</button>
        </div>
      )}

      <Select
        label="Reclassify as" layout="inline" size="sm" className="max-w-90" value={event.type}
        onChange={(to: EventType) => review(event.id, { review: event.review, reason: event.reason, mergedInto: event.mergedInto, reclass: to === detected ? undefined : to })}
        options={EVENT_TYPES.map((t) => [t, `${eventDef(t).label}${t === detected ? ' (detected)' : ''}`] as const)}
      />
    </div>
  );
}
