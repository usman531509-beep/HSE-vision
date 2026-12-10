'use client';

/* The camera wall filled with the sample videos, so the page can be shown working before any real camera is
   connected (or while the analysis service is off). Each tile plays its clip with the boxes the analysis really drew,
   and its alerts open under Recorded videos like a real camera's. */
import { useCamera } from '../../camera/state';
import { Card, Chip, Icon, meta } from '../../ui';
import { ExampleClip, isSample } from './example-clip';
import { AddTile } from './live-feeds';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function SampleWall({ onOpen }: { onOpen: (cameraId: string) => void }) {
  const { videos, cameras, events } = useCamera();
  const samples = videos.filter(isSample);

  return (
    <Card tour="cam-samples" title="Sample cameras" sub="Example footage showing how the wall looks once cameras are connected. Not live.">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 max-nav:grid-cols-1">
        {samples.map((v) => {
          const camera = cameras.find((c) => c.id === v.cameraId);
          if (!camera) return null;
          const open = events.filter((e) => e.videoId === v.id && e.review === 'needs_review' && !e.shadow).length;
          return (
            <figure key={v.id} className="flex flex-col gap-3">
              <ExampleClip video={v} rounded="rounded-[12px]" />
              <figcaption className="flex flex-col gap-2">
                <span className="min-w-0">
                  <b className="flex items-center gap-2 text-[14px] font-semibold">{camera.name}<Chip tone="off">Sample</Chip></b>
                  <span className={meta}>{camera.area || camera.id}</span>
                </span>
                <button type="button" onClick={() => onOpen(camera.id)} className="-mx-1.5 inline-flex items-center gap-2 self-start rounded-[8px] px-1.5 py-1 text-[13px] font-medium hover:bg-sunk">
                  {open ? <Chip tone="watch">{plural(open, 'alert', 'alerts')} to check</Chip> : <Chip tone="low">No alerts to check</Chip>}
                  <span className="text-ink-2">Open</span>
                  <Icon name="send" className="size-3.5" />
                </button>
              </figcaption>
            </figure>
          );
        })}
        <AddTile />
      </div>
    </Card>
  );
}
