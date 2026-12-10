'use client';

/* In the event detail: how the event's person looked on the other cameras of the same area at about the same time
   (doc 08, vision-service/areas.py). A face hidden on this camera may be visible on another. Shown only for live
   clips whose person the area recognised. */
import type { CameraEvent, Video } from '@/lib/camera/types';
import { useCamera } from './state';
import { cx, meta } from '../ui';
import { fieldLabel } from './fields';

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** `surface`: the crops' background, set by the caller so it contrasts with what it sits on. */
export function OtherViews({ event, video, surface = 'bg-sunk' }: { event: CameraEvent; video: Video; surface?: string }) {
  const { cameras } = useCamera();
  const link = event.trackId ? video.people?.find((p) => p.track === event.trackId) : undefined;
  if (!link?.views.length) return null;
  const nameOf = (id: string) => cameras.find((c) => c.id === id)?.name ?? id;

  return (
    <section className="mt-3" aria-label="Seen on other cameras">
      <p className={fieldLabel}>Seen on other cameras</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {link.views.map((v) => (
          <li key={v.src} className={cx('flex w-28 flex-col gap-1 rounded-md p-1.5', surface)}>
            <img src={v.src} alt={`person-${event.trackId} as ${v.cameraId} saw them at ${clock(v.at)}`} className="h-36 w-full rounded-sm bg-cam object-contain" />
            <span className="truncate text-[12px] font-medium">{v.cameraId} · {nameOf(v.cameraId)}</span>
            <span className={meta}>{clock(v.at)}</span>
          </li>
        ))}
      </ul>
      <p className={cx(meta, 'mt-1.5')}>Matched by clothing and build, not by face or name. Check it is the same person before relying on it.</p>
    </section>
  );
}
