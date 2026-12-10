'use client';

import { useState } from 'react';
import { DAY_NAMES } from '@/lib/heat/data';
import { fmtHour, fmtWbgt, forecastWbgt, hottestHour, peakHour, roundWbgt, workRest } from '@/lib/heat/wbgt';
import { Lollipops } from '../../lollipops';
import { useHse } from '../../state';
import { Card, Chip, Num } from '../../ui';
import { useSite } from './site/context';

/** One column per two hours keeps the chips readable; each shows the hotter hour of its pair. */
const STEP = 2;
/** Chart scale, °C WBGT. The floor drops on cool days so their shape still shows instead of sitting flat on the axis. */
const RANGE = { min: 18, max: 34 } as const;

/** The day's WBGT as lollipops. Pick a column to read it; the hottest is picked first. */
export function HeatForecast() {
  const { s } = useHse();
  const { site } = useSite();
  const cols = Array.from({ length: 24 / STEP }, (_, i) => {
    const pair = [0, 1].map((k) => s.heatDay * 24 + i * STEP + k);
    const h = hottestHour(site, pair);
    const value = roundWbgt(forecastWbgt(site, h));
    return { key: String(h), hour: h, label: fmtHour(i * STEP).slice(0, 2), value, title: `${fmtHour(h)} · ${fmtWbgt(value)} °C WBGT · ${workRest(value).short}` };
  });
  const peakCol = Math.floor((peakHour(site, s.heatDay) % 24) / STEP);
  // Picks are per day; null falls back to the peak.
  const [picked, setPicked] = useState<Record<number, number | null>>({});
  const at = picked[s.heatDay] ?? peakCol;
  const c = cols[at];
  const band = workRest(c.value);

  return (
    <Card id="forecast" tour="heat-forecast" title="Heat through the day" sub={`WBGT in the sun · ${DAY_NAMES[s.heatDay].toLowerCase()} · live ${site.place} forecast`}>
      <div className="grid grid-cols-[160px_minmax(0,1fr)] items-end gap-6 max-compact:grid-cols-1">
        <div className="flex flex-col gap-2 pb-2">
          <Num value={fmtWbgt(c.value)} unit="°C" className="text-[48px] font-light" />
          <span className="text-[13px] text-muted">{at === peakCol ? 'Peak' : 'Forecast'} at {fmtHour(c.hour)}</span>
          <span><Chip tone={band.tone}>{band.short}</Chip></span>
        </div>
        <Lollipops
          cols={cols}
          min={Math.min(RANGE.min, Math.floor(Math.min(...cols.map((x) => x.value))))}
          max={RANGE.max}
          selected={at}
          onSelect={(i) => setPicked((p) => ({ ...p, [s.heatDay]: i }))}
          tone={(v) => workRest(v).tone}
          format={(v) => `${fmtWbgt(v)}°`}
          label={`Hourly WBGT forecast in the sun, ${DAY_NAMES[s.heatDay]}`}
          now={s.heatDay === 0 ? Math.floor(site.now / STEP) : undefined}
        />
      </div>
    </Card>
  );
}
