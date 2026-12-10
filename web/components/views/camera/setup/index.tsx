'use client';

/* Camera setup: the cameras on the left, the chosen one on the right as numbered steps. Three steps make a camera
   work (name, picture, gear); areas and videos are optional; rarely changed settings and site-wide rules are folded. */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { cameraState, REQUIRED_STEPS, setupProgress } from '@/lib/camera/setup-progress';
import { hrefOf } from '@/lib/pages';
import { useCamera } from '../../../camera/state';
import { useConfirm } from '../../../confirm';
import { Chip, cx, Foot, link, meta, PageHead, segBtn, segWrap } from '../../../ui';
import { CameraForm } from './camera-form';
import { CameraList } from './camera-list';
import { RulesCard } from './rules-card';
import { VideosCard } from './videos-card';
import { ZoneEditor } from './zone-editor';

const NEXT_STEP = ['Give it a name and say where it is.', 'Choose where its picture comes from.', 'Tick the safety gear to check.'];

/** The chosen camera's name, state and what to do next. */
function CameraSummary() {
  const { camera, zones, videos } = useCamera();
  const p = setupProgress(camera, zones, videos);
  const st = cameraState(camera, videos);
  const next = [p.placed, p.picture, p.gear].findIndex((ok) => !ok);
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-1">
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2.5 text-[24px] leading-tight font-normal tracking-[-0.02em]">{camera.name}<Chip tone={st.tone}>{st.label}</Chip></h2>
        <p className={cx(meta, 'mt-1')}>{next < 0 ? 'Ready. It checks everything you set below.' : `Next: ${NEXT_STEP[next]}`}</p>
      </div>
      <div className="flex items-center gap-2.5" aria-label={`${p.done} of ${REQUIRED_STEPS} steps done`}>
        <span className="flex gap-1" aria-hidden="true">
          {Array.from({ length: REQUIRED_STEPS }, (_, i) => <span key={i} className={cx('h-1.5 w-8 rounded-full', i < p.done ? 'bg-low' : 'bg-track')} />)}
        </span>
        <span className="text-[12.5px] font-medium text-ink-2 tabular-nums">{p.done} of {REQUIRED_STEPS} done</span>
      </div>
    </div>
  );
}

/** Only the chosen camera (a first camera, from Get started), or every camera with the site-wide rules. */
function FocusSwitch() {
  const { setupFocus, setSetupFocus } = useCamera();
  return (
    <div className="flex flex-wrap items-center gap-2.5" data-tour="setup-focus">
      <span className="text-[12.5px] text-muted" id="setup-focus-label">Show</span>
      <div className={segWrap} role="group" aria-labelledby="setup-focus-label">
        <button type="button" className={segBtn} aria-pressed={setupFocus} onClick={() => setSetupFocus(true)}>This camera only</button>
        <button type="button" className={segBtn} aria-pressed={!setupFocus} onClick={() => setSetupFocus(false)}>All cameras</button>
      </div>
    </div>
  );
}

export function CameraSetupView() {
  const { camera, setupFocus } = useCamera();
  const confirm = useConfirm();
  const [dirty, setDirty] = useState(false);
  const onDirty = useCallback((d: boolean) => setDirty(d), []);
  const canLeave = async (): Promise<boolean> => !dirty || confirm({
    danger: true, confirmLabel: 'Leave without saving', title: 'Leave without saving?',
    body: `Your changes to ${camera.name} are not saved yet. Stay and select Save camera to keep them.`,
  });
  return (
    <>
      <PageHead
        title="Camera setup"
        desc={setupFocus
          ? 'Three steps get your camera working: name it, connect its picture, and choose the safety gear to check.'
          : 'Pick a camera, or add one, and work down the steps. Three steps get it working; the rest is optional.'}
        tools={(
          <div className="flex flex-col items-start gap-3">
            <Link href={hrefOf('cameras')} className={link}>← Back to Cameras</Link>
            <FocusSwitch />
          </div>
        )}
      />
      <div className={setupFocus ? 'mx-auto w-full max-w-[960px]' : 'grid grid-cols-[280px_minmax(0,1fr)] items-start gap-(--gutter) max-nav:grid-cols-1'}>
        {setupFocus ? null : <CameraList canLeave={canLeave} />}
        <div className="flex min-w-0 flex-col gap-(--gutter)">
          <CameraSummary />
          {/* Keys reset each draft when the camera changes. */}
          <CameraForm key={`form-${camera.id}`} camera={camera} onDirty={onDirty}>
            <ZoneEditor key={`zones-${camera.id}`} />
            <VideosCard />
          </CameraForm>
          {setupFocus ? null : <RulesCard />}
          <Foot left="Changes are saved in the camera database on this server." />
        </div>
      </div>
    </>
  );
}
