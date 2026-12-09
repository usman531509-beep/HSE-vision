'use client';

/* The last step before saving: fetch one picture from the camera and show it, so the person can see it is the right
   camera, or say in plain words what to fix (lib/camera/stream-failures.ts). */
import { cameraApi } from '@/lib/camera/api';
import { btn, cx, Icon, meta } from '../../../ui';

export type Check =
  | { state: 'idle' }
  | { state: 'testing' }
  | { state: 'ok'; width: number; height: number; preview: string }
  | { state: 'failed'; text: string };

/** Runs the check and reports each state; the owner keeps it, so an edit can clear an old result. */
export async function runCheck(url: string, cameraId: string, report: (c: Check) => void): Promise<void> {
  report({ state: 'testing' });
  try {
    const { width, height, preview } = await cameraApi.testStream(url, cameraId);
    report({ state: 'ok', width, height, preview });
  } catch (err) {
    report({ state: 'failed', text: (err as Error).message });
  }
}

export function PictureCheck({ check, problem, disabled, onRun }: { check: Check; problem: string | null; disabled: boolean; onRun: () => void }) {
  const message = check.state === 'testing' ? 'Connecting to the camera… this can take up to 15 seconds.'
    : check.state === 'failed' ? check.text
      : check.state === 'ok' ? `A still picture from the camera, taken just now (${check.width}×${check.height}). If it is the right camera, select Save camera: live video and analysis start then, on the camera wall.`
        : problem ?? 'Everything is filled in. Check the picture before you save.';
  const tone = check.state === 'failed' ? 'text-act' : check.state === 'ok' ? 'text-low' : '';

  return (
    <section className="flex flex-col gap-2.5" aria-label="Check the picture">
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" className={btn(check.state === 'ok' ? 'light' : 'dark')} disabled={!!problem || disabled || check.state === 'testing'} onClick={onRun}>
          <Icon name={check.state === 'testing' ? 'refresh' : 'eye'} className={cx('size-4', check.state === 'testing' && 'animate-spin motion-reduce:animate-none')} />
          {check.state === 'ok' || check.state === 'failed' ? 'Check again' : 'Check the picture'}
        </button>
      </div>
      <p role="status" aria-live="polite" className={cx(meta, 'flex items-start gap-1.5', tone)}>
        {check.state === 'ok' ? <Icon name="check" className="mt-px size-3.5 flex-none" /> : check.state === 'failed' ? <Icon name="alert" className="mt-px size-3.5 flex-none" /> : null}
        <span>{message}</span>
      </p>
      {check.state === 'ok' ? (
        // A data: URL from the check; next/image adds nothing for it.
        <img src={check.preview} alt="A still picture from the camera, taken just now" className="aspect-video w-full max-w-[480px] rounded-[10px] bg-cam object-contain" />
      ) : null}
    </section>
  );
}
