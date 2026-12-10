/* Custom spot illustrations (transparent WebP in public/heat/illustrations, prompts in docs/illustration-prompts.md).
   Always decorative: the text beside them carries the meaning, so they are hidden from screen readers. */
import Image from 'next/image';
import type { ReactNode } from 'react';
import { cx } from './ui';

export const ILLUSTRATIONS = [
  'sky-sunny', 'sky-partly-cloudy', 'sky-cloudy', 'sky-night',
  'crew-rest-shade', 'new-worker', 'ppe-load', 'wbgt-sensor',
  'alarms-clear', 'alarm-active', 'calibration', 'briefing-clear', 'report-header',
  'forecast-loading', 'forecast-error',
] as const;
export type IllustrationName = (typeof ILLUSTRATIONS)[number];

const BASE = '/heat/illustrations';
/** Rendered size, px. The files are 512 px, so every size stays sharp on a 2x screen. */
const SIZE = { xs: 28, sm: 40, md: 64, lg: 96, xl: 128 } as const;
export type IllustrationSize = keyof typeof SIZE;

export function Illustration({ name, size = 'md', className, preload }: {
  name: IllustrationName; size?: IllustrationSize; className?: string; preload?: boolean;
}) {
  const px = SIZE[size];
  return (
    <Image
      src={`${BASE}/${name}.webp`}
      alt=""
      aria-hidden="true"
      width={px}
      height={px}
      preload={preload}
      // Already small, transparent WebPs: re-encoding gains nothing and a JPEG fallback would lose the transparency.
      unoptimized
      draggable={false}
      className={cx('flex-none object-contain select-none', className)}
    />
  );
}

/** An empty, waiting or failed state: the illustration over a short message and an optional action. */
export function IllustratedNote({ name, children, action, className }: {
  name: IllustrationName; children: ReactNode; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center gap-3 px-6 py-4 text-center', className)}>
      <Illustration name={name} size="lg" />
      <div className="max-w-[300px] text-[13.5px] text-ink-2">{children}</div>
      {action}
    </div>
  );
}
