'use client';

import { useEffect, useRef } from 'react';
import { liveOnly } from '@/lib/camera/rule-modes';
import { useCamera } from '../../camera/state';
import { BigStat } from '../../figures';
import { Chip, cx, Foot, PageHead, Panel, segBtn, segWrap } from '../../ui';
import { ByCameraCard, ReviewCard } from './analytics';
import { EventsCard } from './events';
import { PipelineCard } from './pipeline';
import { PlayerCard } from './player';

const twoCols = 'grid grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-4 max-nav:grid-cols-1';

/** The camera picker, shown in the page header. */
export function CameraHeaderTools() {
  const { cameras, camId, selectCamera } = useCamera();
  const row = useRef<HTMLDivElement>(null);
  // The row scrolls sideways when there are many cameras: keep the chosen one in sight (it may be opened from another page).
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const box = row.current;
    if (!box || !on) return;
    const offset = on.getBoundingClientRect().left - box.getBoundingClientRect().left;
    box.scrollTo({ left: box.scrollLeft + offset - (box.clientWidth - on.clientWidth) / 2, behavior: 'smooth' });
  }, [camId]);
  return (
    <div ref={row} className={cx(segWrap, 'max-w-full overflow-x-auto')} role="group" aria-label="Camera" data-tour="cam-pick">
      {cameras.map((c) => (
        <button key={c.id} type="button" className={segBtn} aria-pressed={c.id === camId} onClick={() => selectCamera(c.id)}>
          <span className="mr-1.5 opacity-60">{c.id}</span>{c.name}
        </button>
      ))}
    </div>
  );
}

/** The three review stats, shown on the right of the page header. */
export function CameraHeaderStats() {
  const { events: all, videos } = useCamera();
  // Shadow-mode rules (FR-C4) are not counted.
  const events = liveOnly(all);
  const open = events.filter((e) => e.review === 'needs_review').length;
  const entries = events.filter((e) => e.type === 'restricted_zone_entry' && e.review !== 'false_alarm').length;
  const analysed = videos.filter((v) => v.status === 'completed').length;
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4" data-tour="cam-stats">
      <BigStat value={open} label="Events to review" badge={<Chip tone={open ? 'watch' : 'low'}>{open ? `${open} open` : 'All done'}</Chip>} />
      <BigStat value={entries} label="Restricted-area entries" badge={<Chip tone={entries ? 'act' : 'low'}>{entries ? 'Act' : 'None'}</Chip>} />
      <BigStat value={analysed} label="Videos analysed" badge={<Chip tone="off">Recorded</Chip>} />
    </div>
  );
}

/** The recorded-analysis body: pipeline, player, events and analytics. */
export function CameraBody() {
  return (
    <Panel>
      <PipelineCard />
      <div className={twoCols}>
        <PlayerCard />
        <EventsCard />
      </div>
      <div className={twoCols}>
        <ByCameraCard />
        <ReviewCard />
      </div>
      <Foot
        left="Person boxes come from a pretrained detector (YOLO). Sample clips are stock footage from Pexels; their safety-gear results are sample values."
        right="A safety officer reviews every event before any action."
      />
    </Panel>
  );
}

export function CameraView() {
  return (
    <>
      <PageHead
        title="Camera analysis"
        desc="Checks recorded site video for people, safety gear and restricted-area entry, and lists what a person needs to review."
        tools={<CameraHeaderTools />}
        aside={<CameraHeaderStats />}
      />
      <CameraBody />
    </>
  );
}
