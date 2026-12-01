'use client';

/* FR-B4 in the event detail: the key frame with the finding boxed, and the 10–20 s clip around the event.
   Both are made in the background by the vision service; until the key frame exists, the contact-sheet still stands in. */
import { useEffect, useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import type { CameraEvent, Video } from '@/lib/camera/types';
import { btn, cx } from '../../ui';
import { Evidence } from './evidence';

const RETRIES = 4;        // a new event's key frame takes a few seconds to make
const RETRY_MS = 4000;

export function EventEvidence({ event, video }: { event: CameraEvent; video: Video }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'none'>('loading');
  const [playing, setPlaying] = useState(false);
  const frame = `${cameraApi.evidenceUrl(video.id, event.id, 'frame')}&n=${attempt}`;

  // After the first failure, try again every RETRY_MS until the frame loads or RETRIES are used up.
  useEffect(() => {
    if (state !== 'loading' || attempt === 0) return;
    const timer = setTimeout(() => setAttempt((a) => a + 1), RETRY_MS);
    return () => clearTimeout(timer);
  }, [attempt, state]);

  const onError = () => {
    if (attempt >= RETRIES) setState('none');
    else if (attempt === 0) setAttempt(1);   // starts the retry timer; later failures just wait for it
  };

  if (state === 'none') return <Evidence event={event} video={video} />;
  return (
    <div className="flex flex-col gap-2">
      {playing ? (
        <video src={cameraApi.evidenceUrl(video.id, event.id, 'clip')} controls autoPlay playsInline className="aspect-video w-full rounded-[10px] bg-cam" aria-label={`Clip around the event: ${event.description}`} />
      ) : (
        <>
          {state === 'loading' ? <Evidence event={event} video={video} /> : null}
          <img
            key={frame} src={frame} alt={`Key frame: ${event.description}`}
            className={cx('aspect-video w-full rounded-[10px] bg-cam object-contain', state === 'loading' && 'hidden')}
            onLoad={() => setState('ready')} onError={onError}
          />
        </>
      )}
      {state === 'ready' ? (
        <button type="button" className={cx(btn('light', 'sm'), 'self-start')} onClick={() => setPlaying((p) => !p)}>
          {playing ? 'Show key frame' : 'Play event clip'}
        </button>
      ) : null}
    </div>
  );
}
