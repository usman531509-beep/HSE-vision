'use client';

/* What a first-time visitor sees on Cameras before any camera is connected: what the cameras do (shown on sample
   footage), three steps, and one button to start. Written for people who do not know what a stream or a model is. */
import Image from 'next/image';
import { btn, Card, cx, Icon, meta, Sq } from '../../ui';
import { ExampleClip, useExampleVideo } from './example-clip';
import { useAddCamera } from './use-add-camera';

const STEPS: [string, string][] = [
  ['Connect a camera', 'A CCTV recorder, an IP camera, or a webcam. You see the picture before you save.'],
  ['Choose what to check', 'Tick the safety gear people must wear and draw any no-go areas on the picture.'],
  ['Check the alerts', 'When something looks wrong you get an alert with the clip. Mark it real or a false alarm.'],
];

const SPOTS: { title: string; text: string; img: string; alt: string }[] = [
  { title: 'Missing safety gear', text: 'Helmets, vests, gloves, masks and hairnets. You pick what each camera checks.', img: '/camera/assembly-2.jpg', alt: 'Workers at an assembly bench' },
  { title: 'Someone in a no-go area', text: 'Draw the area once, like a forklift lane. Anyone who steps in raises an alert.', img: '/camera/aisle-b.jpg', alt: 'A warehouse aisle with a forklift lane' },
  { title: 'Vehicle in a walkway', text: 'Cars and motorbikes that drive into a marked walkway.', img: '/camera/ramp-1.jpg', alt: 'A loading ramp with a pedestrian lane' },
];

/** Entrance delay per item, so the steps arrive one after another. */
const stagger = (i: number) => ({ animationDelay: `${120 + i * 90}ms` });

export function GetStarted({ onTrySamples }: { onTrySamples: () => void }) {
  const { add, adding } = useAddCamera(true);
  const example = useExampleVideo();

  return (
    <>
      <Card title="Get started" tour="cam-start">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center gap-8 max-nav:grid-cols-1">
          <div className="flex flex-col gap-6">
            <div>
              <h3 className="text-[26px] leading-tight font-normal tracking-[-0.02em] max-compact:text-[22px]">Let your cameras watch for safety risks</h3>
              <p className="mt-2 max-w-[460px] text-sm text-muted">
                Connect a camera you already have. It checks every person for safety gear and tells you when someone walks
                into a no-go area. A person always decides what each alert means.
              </p>
            </div>

            <ol className="flex flex-col gap-2">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="flex gap-3.5 rounded-md bg-sunk px-4 py-3 motion-safe:animate-tab-in" style={stagger(i)}>
                  <span className="grid size-7 flex-none place-items-center rounded-full bg-ink text-[12.5px] font-semibold text-paper tabular-nums" aria-hidden="true">{i + 1}</span>
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[14px] font-medium">{title}</b>
                    <span className={meta}>{text}</span>
                  </span>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={btn('dark')} disabled={adding} onClick={() => void add()} data-tour="cam-connect">
                <Icon name="plus" />{adding ? 'Adding…' : 'Connect your first camera'}
              </button>
              <button type="button" className={btn('light')} onClick={onTrySamples}>
                <Icon name="play" />See sample cameras
              </button>
            </div>
          </div>

          <figure className="flex flex-col gap-3">
            {example ? <ExampleClip video={example} /> : <div className="aspect-video rounded-[18px] bg-cam" aria-hidden="true" />}
            <figcaption className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-ink-2">
              <span className="inline-flex items-center gap-1.5"><Sq tone="low" />Wearing the right gear</span>
              <span className="inline-flex items-center gap-1.5"><Sq tone="watch" />Gear may be missing</span>
              <span className="inline-flex items-center gap-1.5"><Sq tone="act" />In a no-go area</span>
            </figcaption>
          </figure>
        </div>
      </Card>

      <Card title="What it spots" sub="Examples from sample footage. Every alert comes with the clip, so you can see for yourself.">
        <ul className="grid grid-cols-3 gap-4 max-nav:grid-cols-2 max-compact:grid-cols-1">
          {SPOTS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2.5 motion-safe:animate-tab-in" style={stagger(i + STEPS.length)}>
              <div className="relative aspect-video overflow-hidden rounded-[12px] bg-cam">
                <Image src={s.img} alt={s.alt} fill sizes="(max-width: 700px) 100vw, 33vw" className="object-cover" />
              </div>
              <b className="text-[14px] font-medium">{s.title}</b>
              <span className={cx(meta, '-mt-1.5')}>{s.text}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
