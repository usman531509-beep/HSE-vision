'use client';

/* After a camera's live picture is saved: the on/off switch, and whether the analysis is really receiving it, in
   words, so the person who set it up knows it worked without opening the camera wall. */
import Link from 'next/link';
import type { Camera } from '@/lib/camera/types';
import { LIVE_STATE, useLiveStatus } from '../../../camera/live-status';
import { LiveSwitch } from '../../../camera/live-switch';
import { Chip, cx, link, meta } from '../../../ui';

const box = 'flex flex-wrap items-center gap-2.5 rounded-[10px] bg-sunk px-3.5 py-2.5';

export function LiveConnection({ camera }: { camera: Camera }) {
  if (!camera.liveOn) {
    return (
      <div className={box}>
        <Chip tone="off">Off</Chip>
        <span role="status" className={cx(meta, 'min-w-0 flex-1')}>Live analysis is switched off. Nothing is watched or recorded until you turn it on.</span>
        <LiveSwitch camera={camera} />
      </div>
    );
  }
  return <Running camera={camera} />;
}

function Running({ camera }: { camera: Camera }) {
  const status = useLiveStatus(camera.id);
  if (!status) return null;
  const st = LIVE_STATE[status.state];
  const text = status.state === 'live'
    ? `Watching live: ${status.people} ${status.people === 1 ? 'person' : 'people'} in view now.`
    : status.state === 'connecting' ? 'Connecting to the camera…'
      : status.state === 'off' ? 'Live analysis is not running for this camera. Ask your administrator to start the analysis service; it picks the camera up by itself.'
        : `${status.error ?? 'The camera stopped sending pictures.'} The analysis keeps trying to reconnect.`;
  return (
    <div className={box}>
      <Chip tone={st.tone}>{st.label}</Chip>
      <span role="status" aria-live="polite" className={cx(meta, 'min-w-0 flex-1', status.state === 'error' && 'text-act')}>{text}</span>
      <LiveSwitch camera={camera} />
      {status.state === 'live' ? <Link href="/camera" className={link}>Open the camera wall</Link> : null}
    </div>
  );
}
