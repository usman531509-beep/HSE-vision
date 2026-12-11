'use client';

import { useMemo, useState } from 'react';
import { WEIGHTS } from '@/lib/heat/engine';
import { CONFIDENT_DAYS, SITE_LOCATION } from '@/lib/heat/outlook/config';
import { predictWeek, summarise, type DayOutlook } from '@/lib/heat/outlook/predict';
import { siteTime } from '@/lib/heat/site';
import { fmtWbgt } from '@/lib/heat/wbgt';
import { Stat } from '../../../figures';
import { Card, Chip, lvl, meta, TEXT } from '../../../ui';
import { useSite } from '../site/context';
import { DayDetail } from './day-detail';
import { DayStrip } from './day-strip';

const pct = (w: number): string => `${Math.round(w * 100)}%`;
const METHOD = `WBGT by the Liljegren method from forecast temperature, humidity, wind and sunshine: in the shade for indoor areas, in the sun for outdoor ones, plus each area's own heat. Risk = heat ${pct(WEIGHTS.heat)}, routine work ${pct(WEIGHTS.work)}, incident history ${pct(WEIGHTS.history)}. Days after the first ${CONFIDENT_DAYS} are less certain.`;

function Summary({ days }: { days: DayOutlook[] }) {
  const s = summarise(days);
  return (
    <div className="grid grid-cols-4 gap-4 max-compact:grid-cols-2">
      <Stat label={`Hottest · ${s.hottest.date}`} value={fmtWbgt(s.hottest.hottest.wbgt)} unit="°C WBGT" />
      <Stat label="Days needing heat controls" value={s.controlDays} unit={`of ${days.length}`} />
      <Stat label="Stop-work hours" value={s.stopHours} unit="h" />
      <Stat label="Highest risk score" value={s.topScore} className={TEXT[lvl(s.topScore)]} />
    </div>
  );
}

/** 7-day heat outlook: each day's predicted peak and risk per area, from the site's live weather forecast. */
export function HeatOutlook() {
  const { series, site } = useSite();
  const days = useMemo(() => predictWeek(series, site.alarms), [series, site.alarms]);
  // Until a day is picked, the hottest one is shown.
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? summarise(days).hottest.index;

  return (
    <Card
      id="outlook"
      tour="heat-outlook"
      title="7-day heat outlook"
      sub={`Open-Meteo forecast for ${SITE_LOCATION.place} · updated ${siteTime(series.issued)}`}
      extra={<Chip tone="low">Live</Chip>}
    >
      <Summary days={days} />
      <DayStrip days={days} selected={selected} onSelect={setPicked} />
      <DayDetail d={days[selected]} />
      <p className={meta}>{METHOD}</p>
    </Card>
  );
}
