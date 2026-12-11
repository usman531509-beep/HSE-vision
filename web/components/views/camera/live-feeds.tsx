'use client';

/* The camera wall: every connected camera's live picture with detection boxes, its state in plain words and the
   alerts waiting on it. Numbers for the technically minded (check rate, connection log, what the models see) sit
   behind "Details" so the wall stays readable.
   Clips with events are saved as videos, so their events show under Recorded videos like any upload. */
import { useEffect, useState, type ReactNode } from 'react';
import { cameraApi } from '@/lib/camera/api';
import type { Camera, LiveStatus } from '@/lib/camera/types';
import { hourMinute } from '@/lib/time-ago';
import { LIVE_STATE, useLiveStatus } from '../../camera/live-status';
import { LiveSwitch } from '../../camera/live-switch';
import { useCamera } from '../../camera/state';
import { Card, Chip, cx, Icon, meta, type IconName } from '../../ui';
import { LivePanel } from './live-panel';
import { OutageLog } from './outage-log';
import { useAddCamera } from './use-add-camera';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const pill = 'pointer-events-none absolute top-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium tabular-nums';

/** The dark picture area: the feed, or an icon and a sentence saying why there is none. */
function Picture({ children, label }: { children: ReactNode; label?: ReactNode }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-[12px] bg-cam text-cam-ink">
      {children}
      {label}
    </div>
  );
}

function NoPicture({ icon, title, text }: { icon: IconName; title: string; text?: string | null }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-6 text-center">
      <Icon name={icon} className="size-5 text-cam-ink/70" />
      <b className="text-[13.5px] font-medium">{title}</b>
      {text ? <span className="max-w-[360px] text-[12px] text-cam-ink/70">{text}</span> : null}
    </div>
  );
}

/** One line on the alerts this camera's live clips raised; opens them when there are any. */
function AlertsLine({ camera, onOpen }: { camera: Camera; onOpen: (cameraId: string) => void }) {
  const { events } = useCamera();
  const live = events.filter((e) => e.cameraId === camera.id && e.videoId.startsWith('live-') && !e.shadow);
  const open = live.filter((e) => e.review === 'needs_review').length;
  if (!live.length) return <span className={meta}>No alerts yet</span>;
  return (
    <button type="button" onClick={() => onOpen(camera.id)} className="inline-flex items-center gap-2 self-start rounded-[8px] px-1.5 py-1 -mx-1.5 text-[13px] font-medium hover:bg-sunk">
      {open ? <Chip tone="watch">{plural(open, 'alert', 'alerts')} to check</Chip> : <Chip tone="low">All alerts checked</Chip>}
      <span className="text-ink-2">Open</span>
      <Icon name="send" className="size-3.5" />
    </button>
  );
}

/** What the models see, the check rate and the connection log: for whoever needs to dig in. */
function Details({ camera, status }: { camera: Camera; status: LiveStatus }) {
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-[6px] text-[12.5px] font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <Icon name="chevron" className="size-3.5 transition-transform group-open:rotate-180" />Details
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {status.state === 'live' ? (
          <>
            <span className={meta}>Checking {status.fps || '…'} frames a second{status.checkFps ? ` (set to ${status.checkFps})` : ''}</span>
            <LivePanel status={status} requiredGear={camera.requiredGear} />
          </>
        ) : null}
        {status.clipsWaiting ? (
          <span className={cx(meta, 'text-watch-ink')} role="status">
            {plural(status.clipsWaiting, 'clip', 'clips')} kept on the analysis computer, to send when the connection returns
          </span>
        ) : null}
        <OutageLog cameraId={camera.id} downSince={status.downSince} lastDay={status.outagesLastDay} />
      </div>
    </details>
  );
}

function Caption({ camera, chip, children }: { camera: Camera; chip: ReactNode; children?: ReactNode }) {
  return (
    <figcaption className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <span className="min-w-0">
          <b className="flex items-center gap-2 text-[14px] font-semibold">{camera.name}{chip}</b>
          <span className={cx(meta, 'block truncate')}>{camera.area || camera.id}</span>
        </span>
        <LiveSwitch camera={camera} />
      </div>
      {children}
    </figcaption>
  );
}

function LiveTile({ camera, onOpen }: { camera: Camera; onOpen: (cameraId: string) => void }) {
  const { reload } = useCamera();
  const status = useLiveStatus(camera.id, reload);
  const [broken, setBroken] = useState(false);
  const live = status?.state === 'live';
  // A fresh <img> once the stream is up again, so the browser reconnects to the feed.
  const feedKey = `${status?.state}-${broken}`;
  useEffect(() => { if (live) setBroken(false); }, [live]);
  const st = LIVE_STATE[status?.state ?? 'connecting'];

  return (
    <figure className="flex flex-col gap-3">
      <Picture label={live ? <span className={cx(pill, 'right-2.5')}>{plural(status.people, 'person', 'people')} in view</span> : null}>
        {live && !broken ? (
          // An MJPEG stream: next/image cannot show it, a plain img can.
          <img key={feedKey} src={cameraApi.liveFeedUrl(camera.id)} alt={`Live view from ${camera.name}, with a box around each person`} className="absolute inset-0 size-full object-contain" onError={() => setBroken(true)} />
        ) : status?.state === 'error' ? (
          <NoPicture icon="camera" title={status.downSince ? `No picture since ${hourMinute(status.downSince)}` : 'No picture right now'} text={status.error} />
        ) : status?.state === 'off' ? (
          <NoPicture icon="pause" title="Not being watched yet" text="The analysis service is not running. Ask your administrator to start it; the camera is picked up by itself." />
        ) : (
          <NoPicture icon="refresh" title="Connecting to the camera…" />
        )}
      </Picture>
      <Caption camera={camera} chip={<Chip tone={st.tone}>{st.label}</Chip>}>
        <AlertsLine camera={camera} onOpen={onOpen} />
        {status ? <Details camera={camera} status={status} /> : null}
      </Caption>
    </figure>
  );
}

/** A camera switched off: no polling, no picture, just the way to turn it back on. */
function PausedTile({ camera, onOpen }: { camera: Camera; onOpen: (cameraId: string) => void }) {
  return (
    <figure className="flex flex-col gap-3">
      <Picture>
        <NoPicture icon="pause" title="Switched off" text="Nothing is watched or recorded. Turn it on below to start again." />
      </Picture>
      <Caption camera={camera} chip={<Chip tone="off">Off</Chip>}>
        <AlertsLine camera={camera} onOpen={onOpen} />
      </Caption>
    </figure>
  );
}

export function AddTile() {
  const { add, adding } = useAddCamera();
  return (
    <button
      type="button" disabled={adding} onClick={() => void add()} data-tour="cam-add"
      className="col-span-full flex items-center gap-3.5 rounded-[12px] bg-sunk px-5 py-4 text-left hover:bg-line disabled:opacity-60"
    >
      <span className="grid size-9 flex-none place-items-center rounded-full bg-ink text-paper" aria-hidden="true"><Icon name="plus" className="size-4.5" /></span>
      <span className="flex flex-col">
        <b className="text-[14px] font-medium">{adding ? 'Adding…' : 'Add another camera'}</b>
        <span className={meta}>You see the picture before you save</span>
      </span>
    </button>
  );
}

/** The connected cameras. `onOpen` switches to Recorded videos for that camera. */
export function LiveFeedsCard({ onOpen }: { onOpen: (cameraId: string) => void }) {
  const { cameras } = useCamera();
  const connected = cameras.filter((c) => c.streamUrl);
  return (
    <Card tour="camera" title="Your cameras" sub="Switch a camera off to stop watching it. Clips with an alert are kept as evidence.">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 max-nav:grid-cols-1">
        {connected.map((c) => (c.liveOn
          ? <LiveTile key={`${c.id}:${c.streamUrl}`} camera={c} onOpen={onOpen} />
          : <PausedTile key={c.id} camera={c} onOpen={onOpen} />))}
        <AddTile />
      </div>
    </Card>
  );
}
