'use client';

/* Adding a camera from the Cameras page: create it, then open Camera setup on it, so "Add camera" is one click and the
   person lands on the new camera rather than on whichever one was selected. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { hrefOf } from '@/lib/pages';
import { useCamera } from '../../camera/state';

/** `focus`: open setup showing only the new camera (a first camera, from Get started). */
export function useAddCamera(focus = false): { add: () => Promise<void>; adding: boolean } {
  const { addCamera, setSetupFocus } = useCamera();
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  const add = async (): Promise<void> => {
    setAdding(true);
    // On failure (or in the read-only preview) the notice bar says why; stay here so it is seen.
    const added = await addCamera();
    setAdding(false);
    if (!added) return;
    setSetupFocus(focus);
    router.push(hrefOf('camera-setup'));
  };
  return { add, adding };
}
