/* One numbered step of setting up a camera. Done steps show a tick and the word "Done", never colour alone. */
import type { ReactNode } from 'react';
import { card, cx, Icon, meta } from '../../../ui';

export function Step({ n, title, hint, done, optional, tour, extra, children }: {
  n: number; title: string; hint: ReactNode; done: boolean; optional?: boolean; tour?: string; extra?: ReactNode; children: ReactNode;
}) {
  return (
    <section data-tour={tour} aria-labelledby={`step-${n}`} className={card}>
      <header className="flex flex-wrap items-start gap-3.5">
        <span
          className={cx('grid size-8 flex-none place-items-center rounded-full text-[13px] font-semibold tabular-nums', done ? 'bg-sage text-ink' : 'bg-ink text-paper')}
          aria-hidden="true"
        >
          {done ? <Icon name="check" className="size-4" stroke={2.5} /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`step-${n}`} className="flex flex-wrap items-center gap-2 text-[16px] font-medium tracking-[-0.01em]">
            <span className="sr-only">Step {n}: </span>{title}
            {done ? <span className="text-[12px] font-medium text-low">Done</span> : optional ? <span className="text-[12px] font-normal text-soft">Optional</span> : null}
          </h2>
          <p className={cx(meta, 'mt-0.5')}>{hint}</p>
        </div>
        {extra ? <div className="max-compact:w-full max-compact:pl-11.5">{extra}</div> : null}
      </header>
      {children}
    </section>
  );
}
