'use client';

import { useState, type ReactNode } from 'react';
import { floorStats } from '@/lib/data';
import { cx, PageHead, Panel, segBtn, segWrap } from '../ui';
import { useCamera } from '../camera/state';
import { CameraBody, CameraHeaderStats, CameraHeaderTools } from './camera';
import { LiveFeedsCard } from './camera/live-feeds';
import { SampleFloor } from './camera/sample-floor';

const TABS = [['live', 'Live'], ['recorded', 'Recorded analysis']] as const;
type Tab = (typeof TABS)[number][0];

function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    // self-start: inside the stretching column the bar would otherwise grow as wide as the row below it.
    <div className={cx(segWrap, 'self-start')} role="tablist" aria-label="Cameras view">
      {TABS.map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={segBtn}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function CamerasView() {
  const [tab, setTab] = useState<Tab>('live');
  const { selectCamera, cameras } = useCamera();
  const connected = cameras.filter((c) => c.streamUrl).length;
  const openRecorded = (cameraId: string) => { selectCamera(cameraId); setTab('recorded'); };
  const live = tab === 'live';

  const tools: ReactNode = (
    <div className="flex flex-col gap-3">
      <TabBar tab={tab} setTab={setTab} />
      {/* Same height on both tabs (the camera picker is the taller one), so the content below starts at the same place. */}
      <div className="flex min-h-11 items-center">
        {live ? (
          <div className="flex flex-wrap gap-[18px] text-[13px] text-muted">
            {connected ? <span><b className="mr-1 font-semibold text-ink tabular-nums">{connected}</b>{connected === 1 ? 'camera' : 'cameras'} connected</span> : null}
            {floorStats.map((f) => <span key={f[1]}><b className="mr-1 font-semibold text-ink tabular-nums">{f[0]}</b>{f[1]}</span>)}
          </div>
        ) : (
          <CameraHeaderTools />
        )}
      </div>
    </div>
  );

  return (
    <>
      <PageHead
        title="Cameras"
        desc={live
          ? 'A live wall of every camera, with detection boxes for what each one sees right now.'
          : 'Analyse recorded site video for people, safety gear and restricted-area entry, and review what it finds.'}
        tools={tools}
        aside={live ? undefined : <CameraHeaderStats />}
      />
      <div key={tab} className="motion-safe:animate-tab-in">
        {live ? (
          <Panel>
            {/* Real cameras only once one is connected; the sample floor always shows, so the online preview has a full page. */}
            {connected ? <LiveFeedsCard onOpen={openRecorded} /> : null}
            <SampleFloor />
          </Panel>
        ) : <CameraBody />}
      </div>
    </>
  );
}
