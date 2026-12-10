'use client';

/* A card whose body folds away behind its title, for detail most people do not need every visit. */
import type { ReactNode } from 'react';
import { card, cx, Icon } from './ui';

export function FoldCard({ title, sub, extra, open, tour, children }: {
  title: ReactNode; sub?: ReactNode; extra?: ReactNode; open?: boolean; tour?: string; children: ReactNode;
}) {
  return (
    <details open={open} data-tour={tour} className={cx(card, 'group not-open:gap-0')}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-[8px] [&::-webkit-details-marker]:hidden">
        <span>
          <span className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.01em]">
            <Icon name="chevron" className="size-4 transition-transform group-open:rotate-180" />{title}
          </span>
          {sub ? <span className="mt-0.5 block pl-6 text-[12.5px] text-muted">{sub}</span> : null}
        </span>
        {extra}
      </summary>
      {children}
    </details>
  );
}
