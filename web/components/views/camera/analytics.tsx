'use client';

import { CORE_EVENT_TYPES, EVENT_GROUPS, eventDef, groupOf, PROCESSING, REVIEW, REVIEWS } from '@/lib/camera/labels';
import { liveOnly } from '@/lib/camera/rule-modes';
import type { CameraEvent } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { Card, Cells, Chip, Legend, meta, Num, Sq, Table } from '../../ui';

const count = (events: CameraEvent[], f: (e: CameraEvent) => boolean) => events.filter(f).length;
/** Columns of counted events: the core's own types, then one per pack group (EventDef.group). */
const COLUMNS: [string, (e: CameraEvent) => boolean][] = [
  ...CORE_EVENT_TYPES.map((t): [string, (e: CameraEvent) => boolean] => [eventDef(t).short, (e) => e.type === t]),
  ...EVENT_GROUPS.map((g): [string, (e: CameraEvent) => boolean] => [g, (e) => groupOf(e.type) === g]),
];

/** Totals per camera over every video analysed in this preview. Shadow-mode rules (FR-C4) are not counted. */
export function ByCameraCard() {
  const { cameras, videos, events: all, camId, selectCamera } = useCamera();
  const events = liveOnly(all);
  const shadow = all.length - events.length;
  return (
    <Card tour="cam-analytics" title="By camera" sub={`Every video analysed in this preview${shadow ? ` · ${shadow} shadow-mode ${shadow === 1 ? 'event' : 'events'} not counted` : ''}`}>
      <Table head={['Camera', 'Videos', 'People tracked', ...COLUMNS.map(([name]) => name), 'To review']}>
        {cameras.map((c) => {
          const vids = videos.filter((v) => v.cameraId === c.id);
          const done = vids.filter((v) => v.status === 'completed');
          const ev = events.filter((e) => e.cameraId === c.id);
          const people = done.reduce((n, v) => n + (v.tracks ? new Set(v.tracks.frames.flatMap(([, b]) => b.map((x) => x[0]))).size : 0), 0);
          const open = count(ev, (e) => e.review === 'needs_review');
          const busy = vids.find((v) => v.status === 'processing' || v.status === 'uploaded');
          return (
            <tr key={c.id}>
              <td>
                <button type="button" className="text-left font-medium hover:underline aria-pressed:underline" aria-pressed={c.id === camId} onClick={() => selectCamera(c.id)}>
                  {c.id} · {c.name}
                </button>
              </td>
              <td>{vids.length}</td>
              <td>{done.length ? people : '–'}</td>
              {COLUMNS.map(([name, f]) => <td key={name}>{done.length ? count(ev, (e) => f(e) && e.review !== 'false_alarm') : '–'}</td>)}
              <td>
                {!vids.length ? <Chip tone="off">No video</Chip>
                  : busy ? <Chip tone={PROCESSING[busy.status].tone}>{PROCESSING[busy.status].label}</Chip>
                  : open ? <Chip tone="watch">{open}</Chip>
                  : <Chip tone="low">Done</Chip>}
              </td>
            </tr>
          );
        })}
      </Table>
    </Card>
  );
}

/** How far the safety officer has got with reviewing, across all cameras; shadow-mode events are left out. */
export function ReviewCard() {
  const events = liveOnly(useCamera().events);
  const total = events.length;
  const by = (r: keyof typeof REVIEW) => count(events, (e) => e.review === r);
  const reviewed = total - by('needs_review');
  return (
    <Card tour="cam-review" note title="Review progress" sub="A person checks every event before anyone acts on it">
      <div className="flex items-end justify-between gap-3">
        <Num value={reviewed} unit={`of ${total}`} className="text-[44px]" />
        <span className={meta}>events reviewed</span>
      </div>
      <Cells n={reviewed} total={Math.max(total, 1)} tone="low" />
      <Legend>
        {REVIEWS.map((r) => (
          <span key={r}><Sq tone={REVIEW[r].tone} />{REVIEW[r].label} · {by(r)}</span>
        ))}
      </Legend>
    </Card>
  );
}
