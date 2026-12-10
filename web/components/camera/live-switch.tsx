'use client';

/* Turns a connected camera's live analysis on or off, saved at once. Off keeps the address and login, so turning it
   back on needs nothing typed again. Shared by the camera wall and Camera setup. */
import { useId, useState } from 'react';
import type { Camera } from '@/lib/camera/types';
import { useCamera } from './state';
import { cx } from '../ui';

export function LiveSwitch({ camera }: { camera: Camera }) {
  const { saveCamera, readOnly } = useCamera();
  const [busy, setBusy] = useState(false);
  const labelId = useId();
  const on = camera.liveOn;

  const toggle = async (): Promise<void> => {
    setBusy(true);
    await saveCamera({ ...camera, liveOn: !on });   // saveCamera reports a failure itself
    setBusy(false);
  };

  return (
    <span className="inline-flex items-center gap-2">
      <span id={labelId} className="text-[12.5px] text-ink-2">Live analysis</span>
      <button
        type="button" role="switch" aria-checked={on} aria-labelledby={labelId} disabled={busy || readOnly} onClick={() => void toggle()}
        className={cx('relative h-6 w-11 flex-none rounded-full transition-colors disabled:opacity-60', on ? 'bg-ink' : 'bg-line-2')}
      >
        <span className={cx('absolute top-0.5 size-5 rounded-full bg-paper shadow transition-[left] motion-reduce:transition-none', on ? 'left-5.5' : 'left-0.5')} aria-hidden="true" />
      </button>
      <span className="w-7 text-[12.5px] font-medium" aria-hidden="true">{busy ? '…' : on ? 'On' : 'Off'}</span>
    </span>
  );
}
