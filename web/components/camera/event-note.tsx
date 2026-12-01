'use client';

/* FR-C1 in the event detail: what the rules found, and, when the vision service has a local VLM set up, a plain
   description of the key frame written by it. Clearly marked as AI-written; without it the rule's own words stand. */
import { useEffect, useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import type { CameraEvent } from '@/lib/camera/types';
import { cx, KV, meta } from '../ui';

// The model runs after the key frame and clip, and on CPU can take up to a minute, so look a few times, slowly.
const TRIES = 3;
const RETRY_MS = 20_000;

/** `surface`: the note's background, set by the caller so it contrasts with what it sits on. */
export function EventNote({ event, surface = 'bg-sunk' }: { event: CameraEvent; surface?: string }) {
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async (n: number): Promise<void> => {
      const text = await cameraApi.eventNote(event.videoId, event.id);
      if (!live) return;
      if (text) setNote(text);
      else if (n + 1 < TRIES) timer = setTimeout(() => void look(n + 1), RETRY_MS);
    };
    void look(0);
    return () => { live = false; clearTimeout(timer); };
  }, [event.videoId, event.id]);

  return (
    <>
      <KV k="What happened" v={event.description} />
      {note ? (
        <div className={cx('mt-2 rounded-md px-3 py-2.5', surface)}>
          <p className="text-[12.5px] font-medium text-ink-2">AI description</p>
          <p className="mt-1 text-[13px]">{note}</p>
          <p className={cx(meta, 'mt-1')}>Written by a local AI model from the key frame. It can be wrong; the rule and the evidence decide.</p>
        </div>
      ) : null}
    </>
  );
}
