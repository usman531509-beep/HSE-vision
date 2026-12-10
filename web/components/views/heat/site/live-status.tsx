'use client';

import { IllustratedNote } from '../../../illustration';
import { btn, cx } from '../../../ui';
import type { LiveState } from './use-site-weather';

/** Loading and failure for the live forecast, in the space the content will fill. */
export function LiveStatus({ live, retry, loading, className = 'min-h-[280px]' }: { live: LiveState; retry: () => void; loading: string; className?: string }) {
  const failed = live.state === 'error';
  return (
    <div role="status" className={cx('grid place-items-center rounded-md bg-sunk', className)}>
      <IllustratedNote
        name={failed ? 'forecast-error' : 'forecast-loading'}
        action={failed ? <button type="button" className={btn('light', 'sm')} onClick={retry}>Try again</button> : undefined}
      >
        <span className={failed ? 'text-act-ink' : 'motion-safe:animate-pulse'}>{failed ? live.message : loading}</span>
      </IllustratedNote>
    </div>
  );
}
