'use client';

/* Seconds left in the step a video is on, from how fast its percent has moved since this page first saw the step. */
import { useEffect, useRef, useState } from 'react';
import { secondsLeft, type ProgressSample } from '@/lib/camera/analysis-progress';
import type { Video } from '@/lib/camera/types';

export function useTimeLeft(video: Video): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const first = useRef<{ key: string; sample: ProgressSample } | null>(null);
  const percent = video.stepPercent;
  // A new step starts a new estimate: steps run at very different speeds.
  const key = `${video.id}:${video.progress ?? 0}`;

  useEffect(() => {
    if (percent === undefined) {
      first.current = null;
      setLeft(null);
      return;
    }
    const latest = { at: Date.now(), percent };
    if (first.current?.key !== key) first.current = { key, sample: latest };
    setLeft(secondsLeft(first.current.sample, latest));
  }, [key, percent]);

  return left;
}
