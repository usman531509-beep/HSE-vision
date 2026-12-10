'use client';

/* A camera's live-analysis status, polled from the vision service, and how each state is shown. Shared by the camera
   wall and Camera setup. */
import { useEffect, useRef, useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import { STREAM } from '@/lib/camera/constants';
import type { LiveStatus } from '@/lib/camera/types';
import type { Tone } from '@/lib/data';

export const LIVE_STATE: Record<LiveStatus['state'], { label: string; tone: Tone }> = {
  live: { label: 'Watching', tone: 'low' },
  connecting: { label: 'Connecting', tone: 'watch' },
  error: { label: 'No picture', tone: 'act' },
  off: { label: 'Not running', tone: 'off' },
  stopped: { label: 'Stopped', tone: 'off' },
};

const UNREACHABLE = (error: string): LiveStatus => ({
  state: 'error', error, people: 0, objects: {}, checkFps: 0, fps: 0, clipsSent: 0, lastClipAt: null, clipsWaiting: 0, downSince: null, outagesLastDay: 0, gear: [],
});

/** Polls one camera's live status every STREAM.pollMs; calls onClip when the service has sent a new clip. */
export function useLiveStatus(cameraId: string, onClip?: () => void): LiveStatus | null {
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const lastClip = useRef<string | null>(null);
  const clipRef = useRef(onClip);
  useEffect(() => { clipRef.current = onClip; });

  useEffect(() => {
    let stopped = false;
    const poll = async (): Promise<void> => {
      try {
        const s = await cameraApi.liveStatus(cameraId);
        if (stopped) return;
        setStatus(s);
        if (s.lastClipAt && lastClip.current && s.lastClipAt !== lastClip.current) clipRef.current?.();
        lastClip.current = s.lastClipAt;
      } catch (err) {
        if (!stopped) setStatus(UNREACHABLE((err as Error).message));
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), STREAM.pollMs);
    return () => { stopped = true; clearInterval(timer); };
  }, [cameraId]);
  return status;
}
