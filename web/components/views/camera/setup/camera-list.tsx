'use client';

/* The cameras down the left of Camera setup: pick one to set it up, or add one. Each says in a word whether it is
   ready, so nobody has to open a table to find the camera that still needs work. */
import { useState } from 'react';
import { cameraState, REQUIRED_STEPS, setupProgress } from '@/lib/camera/setup-progress';
import { useCamera } from '../../../camera/state';
import { btn, card, Chip, cx, Icon, meta } from '../../../ui';

/** `canLeave` resolves false when the person wants to stay on the camera they are editing. */
export function CameraList({ canLeave }: { canLeave: () => Promise<boolean> }) {
  const { cameras, zones, videos, camId, selectCamera, addCamera } = useCamera();
  const [adding, setAdding] = useState(false);

  const add = async (): Promise<void> => {
    if (!(await canLeave())) return;
    setAdding(true);
    await addCamera();   // selects the new camera; a failure is shown in the notice bar
    setAdding(false);
  };

  return (
    <nav aria-label="Cameras" data-tour="setup-cameras" className={cx(card, 'gap-3 p-3! nav:sticky nav:top-4')}>
      <h2 className="px-2 pt-1 text-[13px] font-medium text-muted">Cameras · {cameras.length}</h2>
      <ul className="flex flex-col gap-0.5 max-nav:max-h-72 max-nav:overflow-y-auto">
        {cameras.map((c) => {
          const st = cameraState(c, videos);
          const { done } = setupProgress(c, zones, videos);
          return (
            <li key={c.id}>
              <button
                type="button" aria-current={c.id === camId ? 'true' : undefined} onClick={() => void (async () => { if (c.id !== camId && await canLeave()) selectCamera(c.id); })()}
                className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left hover:bg-sunk aria-[current]:bg-sage"
              >
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[13.5px] font-medium">{c.name}</b>
                  <span className={cx(meta, 'block truncate')}>{done < REQUIRED_STEPS ? `${done} of ${REQUIRED_STEPS} steps done` : c.area || c.id}</span>
                </span>
                <Chip tone={st.tone}>{st.label}</Chip>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={cx(btn('dark'), 'w-full')} disabled={adding} onClick={() => void add()} data-tour="setup-add">
        <Icon name="plus" />{adding ? 'Adding…' : 'Add camera'}
      </button>
    </nav>
  );
}
