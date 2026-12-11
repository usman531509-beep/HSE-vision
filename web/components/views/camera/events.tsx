'use client';

import { useState } from 'react';
import { CORE_EVENT_TYPES, EVENT_GROUPS, eventDef, GEAR_LABEL, groupOf, REVIEW, ruleOf } from '@/lib/camera/labels';
import { PACKS } from '@/lib/camera/packs';
import { EVENT_MERGE_WINDOW_S } from '@/lib/camera/constants';
import { fmtTime } from '@/lib/camera/geometry';
import type { Camera, CameraEvent, EventType, Video } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { Card, Chip, cx, Filters, KV, meta, rowBase, rowBtn } from '../../ui';
import { EventEvidence } from '@/components/camera/event-evidence';
import { EventNote } from '@/components/camera/event-note';
import { OtherViews } from '@/components/camera/other-views';
import { ReviewActions } from '@/components/camera/review-actions';
import { ShadowChip } from '@/components/camera/shadow-chip';

/** `group:<name>`: every event type of a pack's group (EventDef.group). */
type Filter = 'all' | 'review' | `group:${string}` | EventType;
const FILTERS: [Filter, string][] = [
  ['all', 'All'], ['review', 'Needs review'],
  ...CORE_EVENT_TYPES.map((t): [Filter, string] => [t, eventDef(t).short]),
  ...EVENT_GROUPS.map((g): [Filter, string] => [`group:${g}`, g]),
];

const matches = (e: CameraEvent, f: Filter): boolean =>
  f === 'all' || (f === 'review' ? e.review === 'needs_review' : f.startsWith('group:') ? `group:${groupOf(e.type)}` === f : e.type === f);

/** "No people were detected and no X was broken in this video": what the packs checked, for a video without events. */
const nothingFound = (video: Video) =>
  ['No people were detected', ...PACKS.flatMap((p) => p.nothingFound?.(video) ?? [])].join(' and ') + ' in this video.';

/** Why some of the camera's gear rules could not be applied to this video, or null when all were. */
function gearGap(video: Video | null, camera: Camera): string | null {
  if (!video || video.status !== 'completed' || !camera.requiredGear.length) return null;
  if (!video.gear) return 'This video was analysed before safety-gear checks were added. Upload it again to check gear.';
  if (!video.gear.checked.length) return 'Safety gear was not checked because the gear model was not available on the analysis server.';
  const unchecked = camera.requiredGear.filter((g) => !video.gear?.checked.includes(g)).map((g) => GEAR_LABEL[g]);
  if (!unchecked.length) return null;
  return `${unchecked.join(' and ')} cannot be checked by the gear model yet, so ${unchecked.length === 1 ? 'that rule is' : 'those rules are'} skipped for this video.`;
}

export function EventsCard() {
  const { video, camera, events, eventId, selectEvent } = useCamera();
  const [filter, setFilter] = useState<Filter>('all');
  const vEvents = video ? events.filter((e) => e.videoId === video.id) : [];
  const shown = vEvents.filter((e) => matches(e, filter));
  const open = vEvents.filter((e) => e.review === 'needs_review').length;
  const gap = gearGap(video, camera);

  return (
    <Card
      tour="cam-events"
      title="Events in this video"
      sub={video?.status === 'completed' ? `${vEvents.length} ${vEvents.length === 1 ? 'event' : 'events'} · ${open} to review` : 'Waiting for analysis'}
    >
      {vEvents.length ? <Filters label="Show events" options={FILTERS} value={filter} onChange={setFilter} /> : null}
      {gap ? <p className={meta}>{gap}</p> : null}
      <Body video={video} total={vEvents.length} shown={shown} eventId={eventId} onPick={(id) => selectEvent(id === eventId ? null : id)} />
    </Card>
  );
}

function Body({ video, total, shown, eventId, onPick }: { video: Video | null; total: number; shown: CameraEvent[]; eventId: string | null; onPick: (id: string) => void }) {
  if (!video) return <p className={meta}>Upload a video for this camera to see its events here.</p>;
  if (video.status === 'failed') return <p className={meta}>Analysis did not run because the file could not be read.</p>;
  if (video.status !== 'completed') return <p className={meta}>Events appear here when analysis finishes.</p>;
  if (!total) {
    return (
      <p className="text-[13.5px]">
        {video.tracks?.frames.some(([, b]) => b.length) ? 'No events. Everyone seen in this video met the rules set for this camera.'
          : nothingFound(video)}
      </p>
    );
  }
  if (!shown.length) return <p className={meta}>No events match this filter.</p>;
  return (
    <ul className="flex flex-col">
      {shown.map((e) => (
        <li key={e.id} className="border-t border-line first:border-t-0">
          <button type="button" aria-pressed={e.id === eventId} aria-expanded={e.id === eventId} onClick={() => onPick(e.id)} className={cx('grid grid-cols-[44px_minmax(0,1fr)_auto]', rowBase, rowBtn, 'border-t-0')}>
            <span className="text-[12.5px] text-muted tabular-nums">{fmtTime(e.t)}</span>
            <span className="min-w-0">
              <b className="block truncate text-[13.5px] font-medium">{eventDef(e.type).label}</b>
              <span className={cx(meta, 'block truncate')}>{e.description} · {e.confidence.toFixed(2)}{e.repeats > 1 ? ` · seen ${e.repeats}×` : ''}</span>
            </span>
            <span className="flex items-center gap-3">
              {e.shadow ? <ShadowChip /> : null}
              <Chip tone={REVIEW[e.review].tone}>{REVIEW[e.review].label}</Chip>
            </span>
          </button>
          {e.id === eventId ? <Detail event={e} video={video} /> : null}
        </li>
      ))}
    </ul>
  );
}

function Detail({ event, video }: { event: CameraEvent; video: Video }) {
  const { zones } = useCamera();
  // Side by side only when the panel itself has room: it sits in a narrow column beside the player on most
  // screens, where the window is wide but the details would be squeezed to one word a line.
  return (
    <div className="@container mb-2 rounded-md bg-sunk px-3 pt-3 pb-3.5">
    <div className="grid gap-4 @[600px]:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <EventEvidence key={event.id} event={event} video={video} />
      <div>
        <KV k="Evidence frame" v={`#${event.frame} · ${fmtTime(event.t)}`} />
        <KV k="Rule" v={ruleOf(event, zones)} />
        <KV k="Confidence" v={event.confidence.toFixed(2)} />
        {event.repeats > 1 ? <KV k="Seen" v={`${event.repeats} times within ${EVENT_MERGE_WINDOW_S / 60} min`} /> : null}
        <EventNote event={event} surface="bg-paper" />
        <OtherViews event={event} video={video} surface="bg-paper" />
        <p className={cx(meta, 'mt-2')}>
          {eventDef(event.type).note ?? `person-${event.trackId} is a tracking number for this video only, not a name.`}
        </p>
        <div className="mt-3"><ReviewActions event={event} /></div>
      </div>
    </div>
    </div>
  );
}
