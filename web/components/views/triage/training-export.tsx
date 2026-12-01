'use client';

/* FR-D5 on the triage page: download reviewers' decisions as a YOLO training set, filtered by decision and date. */
import { useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import { TRAINING_FILTERS, trainingUse, type TrainingFilter } from '@/lib/camera/training';
import { useCamera } from '../../camera/state';
import { btn, Card, cx, meta } from '../../ui';
import { field, fieldLabel } from '@/components/camera/fields';

export function TrainingExportCard() {
  const { events } = useCamera();
  const [decision, setDecision] = useState<TrainingFilter>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // An upper bound: the server also needs each event's clean frame, and lists the ones it could not include.
  const count = events.filter((e) => {
    const use = trainingUse(e);
    const day = (e.decidedAt ?? '').slice(0, 10);
    return use && (decision === 'all' || use === decision) && (!from || day >= from) && (!to || day <= to);
  }).length;

  return (
    <Card
      title="Training data"
      sub="Decisions become YOLO training examples: accepted events are labelled with their final type, events rejected as “Not a violation” or “Wrong object detected” are hard negatives. Unclear rejections and merged duplicates are left out."
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Decisions</span>
          <select className={cx(field, 'h-9 w-auto')} value={decision} onChange={(e) => setDecision(e.target.value as TrainingFilter)}>
            {TRAINING_FILTERS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Decided from</span>
          <input type="date" className={cx(field, 'h-9 w-auto')} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>to</span>
          <input type="date" className={cx(field, 'h-9 w-auto')} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        <a className={cx(btn('dark', 'sm'), !count && 'pointer-events-none opacity-50')} aria-disabled={!count} tabIndex={count ? undefined : -1} href={cameraApi.trainingExportUrl({ decision, from, to })} download>
          Download zip
        </a>
        <span className={meta}>Up to {count} {count === 1 ? 'example' : 'examples'}. Images, labels, data.yaml and manifest.csv.</span>
      </div>
    </Card>
  );
}
