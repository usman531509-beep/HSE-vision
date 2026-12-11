'use client';

/* Cameras: one page, two tabs. Live shows the camera wall once a camera is connected, and a short "get started" with
   sample footage before that, so a first visit explains itself. Recorded videos is the analysis of uploaded clips. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { liveOnly } from '@/lib/camera/rule-modes';
import { hrefOf } from '@/lib/pages';
import { useCamera } from '../camera/state';
import { BigStat } from '../figures';
import { btn, Chip, Icon, PageHead, Panel, segBtn, segWrap } from '../ui';
import { CameraBody, CameraHeaderStats, CameraHeaderTools } from './camera';
import { GetStarted } from './camera/get-started';
import { LiveFeedsCard } from './camera/live-feeds';
import { SampleWall } from './camera/sample-wall';

const TABS = [['live', 'Live cameras'], ['recorded', 'Recorded videos']] as const;
type Tab = (typeof TABS)[number][0];

const DESC: Record<'start' | 'sample' | 'yours' | 'recorded', string> = {
  start: 'Turn the cameras you already have into a safety helper. It spots missing safety gear and people in no-go areas, and asks you to check each one.',
  sample: 'Sample cameras playing example footage, to show how the wall works once your own cameras are connected.',
  yours: 'Your cameras, live. Each one checks people for safety gear and no-go areas, and raises an alert for you to check.',
  recorded: 'Upload a video and see what the checks find in it. Every finding waits for a person to confirm it.',
};

function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <div className={segWrap} role="tablist" aria-label="Cameras view">
      {TABS.map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={segBtn}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** How many cameras are on and how many live alerts wait for a person, with the way to them. */
function LiveStats() {
  const { cameras, events } = useCamera();
  const connected = cameras.filter((c) => c.streamUrl);
  const on = connected.filter((c) => c.liveOn).length;
  const open = liveOnly(events).filter((e) => e.videoId.startsWith('live-') && e.review === 'needs_review').length;
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4" data-tour="cam-live-stats">
      <BigStat value={on} unit={`of ${connected.length}`} label="Cameras on" badge={<Chip tone={on ? 'low' : 'off'}>{on ? 'Watching' : 'All off'}</Chip>} />
      <BigStat
        value={open} label="Alerts to check"
        badge={open
          ? <Link href={hrefOf('triage')} className="inline-flex items-center gap-1 text-[13px] font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">Check them<Icon name="send" className="size-3.5" /></Link>
          : <Chip tone="low">All clear</Chip>}
      />
    </div>
  );
}

/* What the Live tab shows. It opens on the cameras really connected once there is one, else on the first-visit view;
   the switch moves between those and the sample wall (example footage). */
const VIEWS = [['start', 'First visit'], ['sample', 'Sample cameras'], ['yours', 'Your cameras']] as const;
type LiveView = (typeof VIEWS)[number][0];

function ViewSwitch({ view, setView, hasLive }: { view: LiveView; setView: (v: LiveView) => void; hasLive: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5" data-tour="cam-view">
      <span className="text-[12.5px] text-muted" id="cam-view-label">Show</span>
      <div className={segWrap} role="group" aria-labelledby="cam-view-label">
        {VIEWS.filter(([key]) => key !== 'yours' || hasLive).map(([key, label]) => (
          <button key={key} type="button" className={segBtn} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

export function CamerasView() {
  const [tab, setTab] = useState<Tab>('live');
  // Null until someone picks a view, so the page follows whether a camera is connected (cameras load after first paint).
  const [view, setView] = useState<LiveView | null>(null);
  const { selectCamera, cameras, setSetupFocus } = useCamera();
  const hasLive = cameras.some((c) => c.streamUrl);
  const openRecorded = (cameraId: string) => { selectCamera(cameraId); setTab('recorded'); };
  const live = tab === 'live';
  // "Your cameras" needs a connected camera; without one it falls back to the first visit.
  const chosen = view ?? (hasLive ? 'yours' : 'start');
  const shown: LiveView = chosen === 'yours' && !hasLive ? 'start' : chosen;
  const firstVisit = live && shown === 'start';

  const tools: ReactNode = (
    <div className="flex min-w-0 max-w-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <TabBar tab={tab} setTab={setTab} />
        {firstVisit ? null : <Link href={hrefOf('camera-setup')} className={btn('light')} onClick={() => setSetupFocus(false)}>Camera setup</Link>}
      </div>
      {live ? <ViewSwitch view={shown} setView={setView} hasLive={hasLive} /> : <CameraHeaderTools />}
    </div>
  );

  return (
    <>
      <PageHead
        title="Cameras"
        desc={live ? DESC[shown] : DESC.recorded}
        tools={tools}
        aside={live ? (shown === 'yours' ? <LiveStats /> : undefined) : <CameraHeaderStats />}
      />
      <div key={`${tab}-${shown}`} className="motion-safe:animate-tab-in">
        {!live ? <CameraBody /> : (
          <Panel>
            {shown === 'yours' ? <LiveFeedsCard onOpen={openRecorded} />
              : shown === 'sample' ? <SampleWall onOpen={openRecorded} />
                : <GetStarted onTrySamples={() => setView('sample')} />}
          </Panel>
        )}
      </div>
    </>
  );
}
