'use client';

import { fmtHour, fmtWbgt, WORK_REST, workRest } from '@/lib/heat/wbgt';
import { cx, FILL, meta } from '../../../ui';

const HOURS = 24;
const AXIS = [0, 6, 12, 18] as const;
/** Bar height range, %: the coolest hour still shows as a bar, not a gap. */
const BAR = { min: 18, span: 82 } as const;

/**
 * Today's WBGT, hour by hour, as bars. Same grammar as the outlook's hour strip: only hours that need heat controls
 * take a colour, so the hot part of the day stands out; hours already gone are faded and the hour now is dark.
 */
export function WbgtDay({ values, now, label }: { values: number[]; now: number; label: string }) {
  const max = Math.max(...values), min = Math.min(...values);
  const peak = values.indexOf(max);
  const nowHour = Math.floor(now);

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium">{label}</span>
        <span className={meta}>Peak <b className="font-medium text-ink tabular-nums">{fmtWbgt(max)}°</b> at {fmtHour(peak)} · {workRest(max).short}</span>
      </figcaption>
      <div className="grid h-20 grid-cols-24 items-end gap-[3px]" role="img" aria-label={`${label}: from ${fmtWbgt(min)} to ${fmtWbgt(max)} °C, peak at ${fmtHour(peak)}`}>
        {values.slice(0, HOURS).map((v, h) => {
          const band = workRest(v);
          const fill = h === nowHour ? 'bg-ink' : band === WORK_REST[0] ? 'bg-line-2' : FILL[band.tone];
          const height = max === min ? BAR.min + BAR.span / 2 : BAR.min + ((v - min) / (max - min)) * BAR.span;
          return (
            <span
              key={h}
              title={`${fmtHour(h)} · ${fmtWbgt(v)} °C · ${band.short}`}
              className={cx('rounded-[2px] transition-opacity', fill, h < nowHour && 'opacity-45')}
              style={{ height: `${height.toFixed(0)}%` }}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-24 text-[11px] text-muted tabular-nums" aria-hidden="true">
        {AXIS.map((h) => <span key={h} style={{ gridColumnStart: h + 1 }} className="col-span-6">{fmtHour(h).slice(0, 2)}</span>)}
      </div>
    </figure>
  );
}
