'use client';

import { useState, type ReactNode } from 'react';
import { PageHead } from '../ui';
import { useCamera } from '../camera/state';
import { CameraBody, CameraHeaderStats, CameraHeaderTools } from './camera';
import { LiveFeedsCard } from './camera/live-feeds';

const TABS = [['live', 'Live'], ['recorded', 'Recorded analysis']] as const;
type Tab = (typeof TABS)[number][0];

function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <div className="inline-flex gap-0.5 rounded-[8px] bg-paper p-1 ring-1 ring-line" role="tablist" aria-label="Cameras view">
      {TABS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={tab === key}
          onClick={() => setTab(key)}
          className="h-9 whitespace-nowrap rounded-[7px] px-4 text-[13px] font-medium text-ink-2 hover:bg-sunk aria-selected:bg-ink aria-selected:text-paper"
        >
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
      {live ? (
        <p className="text-[13px] text-muted">
          <b className="mr-1 font-semibold text-ink tabular-nums">{connected}</b>{connected === 1 ? 'camera' : 'cameras'} connected
        </p>
      ) : (
        <CameraHeaderTools />
      )}
    </div>
  );

  return (
    <>
      <PageHead
        title="Cameras"
        desc={live
          ? 'A live wall of every connected camera, with detection boxes and what the models see right now.'
          : 'Analyse recorded site video for people, safety gear and restricted-area entry, and review what it finds.'}
        tools={tools}
        aside={live ? undefined : <CameraHeaderStats />}
      />
      {live ? <LiveFeedsCard onOpen={openRecorded} /> : <CameraBody />}
    </>
  );
}
