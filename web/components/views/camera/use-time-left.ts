'use client';

/* Seconds left in the step a video is on, from how fast its percent has moved over the last RATE_WINDOW_MS. */
import { useEffect, useRef, useState } from 'react';
import { RATE_WINDOW_MS, secondsLeft, type ProgressSample } from '@/lib/camera/analysis-progress';
import type { Video } from '@/lib/camera/types';

export function useTimeLeft(video: Video): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const samples = useRef<{ key: string; list: ProgressSample[] }>({ key: '', list: [] });
  const percent = video.stepPercent;
  // A new step starts a new estimate: steps run at very different speeds.
  const key = `${video.id}:${video.progress ?? 0}`;

  useEffect(() => {
    if (percent === undefined) {
      samples.current = { key: '', list: [] };
      setLeft(null);
      return;
    }
    const latest = { at: Date.now(), percent };
    const kept = samples.current.key === key ? samples.current.list.filter((s) => latest.at - s.at <= RATE_WINDOW_MS) : [];
    const list = [...kept, latest];
    samples.current = { key, list };
    setLeft(secondsLeft(list[0], latest));
  }, [key, percent]);

  return left;
}
