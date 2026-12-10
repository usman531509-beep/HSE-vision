'use client';

import { useState } from 'react';
import { isSampleClip } from '@/lib/camera/constants';
import { PROCESSING } from '@/lib/camera/labels';
import { fmtTime } from '@/lib/camera/geometry';
import type { Video } from '@/lib/camera/types';
import { useCamera } from '../../../camera/state';
import { useConfirm } from '../../../confirm';
import { btn, Chip, cx, meta } from '../../../ui';
import { Step } from './step';
import { UploadButton } from '../upload-button';

const isBusy = (v: Video) => v.status === 'uploaded' || v.status === 'processing';

/** The selected camera's videos, with delete. */
export function VideosCard() {
  const { camera, videos, events } = useCamera();
  const camVideos = videos.filter((v) => v.cameraId === camera.id);

  return (
    <Step n={5} tour="setup-videos" title="Recorded videos" optional done={camVideos.length > 0} hint="Upload a clip to check it, or to try the camera without a live picture. Uploads are kept straight away." extra={<UploadButton cameraId={camera.id} kind="light" size="sm" />}>
      {camVideos.length ? (
        <ul className="flex flex-col gap-1.5">
          {camVideos.map((v) => {
            const ev = events.filter((e) => e.videoId === v.id);
            const reviewed = ev.filter((e) => e.review !== 'needs_review').length;
            const found = v.status === 'completed' ? ` · ${ev.length ? `${ev.length} ${ev.length === 1 ? 'alert' : 'alerts'}, ${reviewed} checked` : 'nothing found'}` : '';
            return (
              <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] bg-sunk px-4 py-3">
                <span className="min-w-0 flex-1 basis-56">
                  <b className="block truncate text-[13.5px] font-medium" title={v.fileName}>{v.fileName}</b>
                  <span className={meta}>{v.recordedAt}{v.durationS ? ` · ${fmtTime(v.durationS)}` : ''}{found}</span>
                </span>
                <Chip tone={PROCESSING[v.status].tone}>{PROCESSING[v.status].label}</Chip>
                <DeleteVideo video={v} events={ev.length} reviewed={reviewed} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={meta}>No videos for this camera yet.</p>
      )}
    </Step>
  );
}

function DeleteVideo({ video, events, reviewed }: { video: Video; events: number; reviewed: number }) {
  const { deleteVideo } = useCamera();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const sample = isSampleClip(video.src);

  const onDelete = async (): Promise<void> => {
    if (isBusy(video)) {
      await confirm({ notice: true, title: 'Still being analysed', body: 'Wait until the analysis finishes, then delete the video.' });
      return;
    }
    const ok = await confirm({
      danger: true,
      confirmLabel: 'Delete video',
      title: `Delete ${video.fileName}?`,
      body: (
        <>
          <p>{events ? `Its ${events} ${events === 1 ? 'event' : 'events'}${reviewed ? `, including ${reviewed} already reviewed,` : ''} will be removed too.` : 'It has no events.'}</p>
          <p className="mt-2">{sample ? 'This is a sample clip: it is removed from this camera, and the file stays in the app.' : 'The uploaded file is deleted from the server. This cannot be undone.'}</p>
        </>
      ),
    });
    if (!ok) return;
    setBusy(true);
    await deleteVideo(video.id);
    setBusy(false);
  };

  return (
    <button type="button" className={cx(btn('light', 'sm'), 'text-act-ink')} disabled={busy} onClick={() => void onDelete()} aria-label={`Delete ${video.fileName}`}>
      {busy ? 'Deleting…' : 'Delete'}
    </button>
  );
}
