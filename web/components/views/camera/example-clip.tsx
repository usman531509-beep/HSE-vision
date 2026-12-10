'use client';

/* A sample clip playing on a loop with the boxes the analysis really drew on it, so a first-time visitor sees what
   the cameras do before connecting one. Uses the sample video whose camera has an area drawn (it shows the most). */
import { useEffect, useRef } from 'react';
import { isSampleClip } from '@/lib/camera/constants';
import { boxesAt } from '@/lib/camera/geometry';
import { describeBoxes } from '@/lib/camera/status';
import type { Video } from '@/lib/camera/types';
import { useCamera } from '../../camera/state';
import { Boxes, FrameLayer, ZoneShape } from './overlay';
import { useVideoTime } from './use-video-time';

/** An analysed sample clip, with the boxes to draw on it. */
export const isSample = (v: Video): boolean => v.status === 'completed' && !!v.tracks && isSampleClip(v.src);

/** The sample to show: one with an area drawn first, else any analysed sample. */
export function useExampleVideo(): Video | null {
  const { videos, zones } = useCamera();
  const samples = videos.filter(isSample);
  return samples.find((v) => zones.some((z) => z.cameraId === v.cameraId)) ?? samples[0] ?? null;
}

export function ExampleClip({ video, rounded = 'rounded-[18px]' }: { video: Video; rounded?: string }) {
  const { cameras, zones, sightings, events } = useCamera();
  const ref = useRef<HTMLVideoElement>(null);
  const { t } = useVideoTime(ref, video.src);
  const camera = cameras.find((c) => c.id === video.cameraId);

  // Motion only for people who have not asked the system to reduce it; they see the first frame with its boxes.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.play().catch(() => { /* Autoplay refused by the browser: the poster and boxes still show. */ });
  }, [video.src]);

  if (!camera || !video.tracks) return null;
  const camZones = zones.filter((z) => z.cameraId === camera.id);
  const boxes = describeBoxes(boxesAt(video.tracks, t), camera, zones, sightings, events, video.id);

  return (
    <div className={`relative aspect-video overflow-hidden bg-cam text-cam-ink ${rounded}`}>
      <video ref={ref} src={video.src} poster={video.poster} muted loop playsInline preload="metadata" className="absolute inset-0 size-full object-cover" aria-hidden="true" />
      <FrameLayer label="Example: each person gets a box. Green has the right safety gear, amber may be missing some, red is inside a no-go area.">
        {camZones.map((z) => <ZoneShape key={z.id} zone={z} />)}
        <Boxes boxes={boxes} ids />
      </FrameLayer>
      <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium">
        <span className="size-1.5 rounded-full bg-lime motion-safe:animate-pulse" aria-hidden="true" />Example footage
      </span>
    </div>
  );
}
