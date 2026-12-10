'use client';

/* Cameras connected by a stream address: their live picture with detection boxes, what the models see now, and
   whether analysis is running.
   Clips with events are saved as videos, so their events show under Recorded analysis like any upload. */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import type { Camera } from '@/lib/camera/types';
import { LIVE_STATE, useLiveStatus } from '../../camera/live-status';
import { LiveSwitch } from '../../camera/live-switch';
import { useCamera } from '../../camera/state';
import { btn, Card, Chip, cx, Icon, meta } from '../../ui';
import { LivePanel } from './live-panel';
import { OutageLog } from './outage-log';

function LiveTile({ camera, onOpen }: { camera: Camera; onOpen: (cameraId: string) => void }) {
  const { reload, events } = useCamera();
  const status = useLiveStatus(camera.id, reload);
  const [broken, setBroken] = useState(false);
  const live = status?.state === 'live';
  // A fresh <img> once the stream is up again, so the browser reconnects to the feed.
  const feedKey = `${status?.state}-${broken}`;
  useEffect(() => { if (live) setBroken(false); }, [live]);
  const liveEvents = events.filter((e) => e.cameraId === camera.id && e.videoId.startsWith('live-'));
  const open = liveEvents.filter((e) => e.review === 'needs_review').length;
  const st = LIVE_STATE[status?.state ?? 'connecting'];

  return (
    <div className="flex flex-col gap-2.5">
    <figure className="flex flex-col gap-2">
      <div className="relative aspect-video overflow-hidden rounded-[12px] bg-cam text-cam-ink">
        {live && !broken ? (
          // An MJPEG stream: next/image cannot show it, a plain img can.
          <img key={feedKey} src={cameraApi.liveFeedUrl(camera.id)} alt={`Live view from ${camera.name}, with a box around each detection`} className="absolute inset-0 size-full object-contain" onError={() => setBroken(true)} />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-4 text-center text-[12.5px] text-cam-ink/80">
            <span className="inline-flex items-center gap-1.5"><Icon name="camera" className="size-4" />{status?.state === 'error' ? 'No picture' : status?.state === 'off' ? 'Live analysis is not running' : 'Connecting…'}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-black/45 px-2.5 py-1.5 text-[10.5px] font-medium tabular-nums">
          <span>{camera.id}</span>
          {live ? <span>{status.people} {status.people === 1 ? 'person' : 'people'} in view</span> : null}
        </div>
      </div>
      <figcaption className="flex flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <b className="truncate text-[13px] font-semibold">{camera.name}</b>
          <Chip tone={st.tone}>{st.label}</Chip>
        </span>
        <LiveSwitch camera={camera} />
        {status?.error ? <span className={cx(meta, 'text-act')} role="alert">{status.error}</span> : null}
        {status?.clipsWaiting ? (
          <span className={cx(meta, 'text-watch-ink')} role="status">
            {status.clipsWaiting} {status.clipsWaiting === 1 ? 'clip' : 'clips'} kept on the analysis computer, to send when the connection returns
          </span>
        ) : null}
        {live ? (
          <span className={meta}>
            Checking {status.fps ? `${status.fps}` : '…'} frames a second{status.checkFps ? ` (set to ${status.checkFps})` : ''} · {liveEvents.length} {liveEvents.length === 1 ? 'event' : 'events'} saved{open ? `, ${open} to review` : ''}
          </span>
        ) : null}
        {liveEvents.length ? (
          <button type="button" className={cx(btn('light', 'sm'), 'self-start')} onClick={() => onOpen(camera.id)}>Review live events</button>
        ) : null}
        {status ? <OutageLog cameraId={camera.id} downSince={status.downSince} lastDay={status.outagesLastDay} /> : null}
      </figcaption>
    </figure>
    {live ? <LivePanel status={status} requiredGear={camera.requiredGear} /> : null}
    </div>
  );
}

/** A connected camera whose live analysis is switched off: no polling, no picture, just the way to turn it back on. */
function PausedTile({ camera }: { camera: Camera }) {
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-[12px] bg-cam p-4 text-center text-[12.5px] text-cam-ink/80">
        <span className="inline-flex items-center gap-1.5"><Icon name="pause" className="size-4" />Live analysis is off</span>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center bg-black/45 px-2.5 py-1.5 text-[10.5px] font-medium tabular-nums">{camera.id}</div>
      </div>
      <figcaption className="flex flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <b className="truncate text-[13px] font-semibold">{camera.name}</b>
          <Chip tone="off">Off</Chip>
        </span>
        <LiveSwitch camera={camera} />
        <span className={meta}>Not watched and nothing is recorded. The address and login are kept; turn it on to start again.</span>
      </figcaption>
    </figure>
  );
}

/** The connected cameras, or how to connect one. `onOpen` switches to Recorded analysis for that camera. */
export function LiveFeedsCard({ onOpen }: { onOpen: (cameraId: string) => void }) {
  const { cameras } = useCamera();
  const connected = cameras.filter((c) => c.streamUrl);
  return (
    <Card
      tour="camera"
      title="Camera wall"
      sub={connected.length ? 'Live analysis of every connected camera; switch each on or off. Footage with an event is saved as evidence under Recorded analysis.' : 'No camera is connected to a live stream yet.'}
      extra={<Link href="/camera/setup" className={btn('light', 'sm')}>Camera setup</Link>}
    >
      {connected.length ? (
        <div className="grid grid-cols-2 gap-6 max-nav:grid-cols-1">
          {connected.map((c) => (c.liveOn
            ? <LiveTile key={`${c.id}:${c.streamUrl}`} camera={c} onOpen={onOpen} />
            : <PausedTile key={c.id} camera={c} />))}
        </div>
      ) : (
        <p className={meta}>Open Camera setup, pick a camera and choose where its live picture comes from. The setup walks you through it and shows the picture before you save.</p>
      )}
    </Card>
  );
}
