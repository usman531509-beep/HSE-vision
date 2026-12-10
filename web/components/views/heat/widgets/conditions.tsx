'use client';

import { CloudSun, Droplets, Sun, Wind, type LucideIcon } from 'lucide-react';
import { fmtClock } from '@/lib/heat/dates';
import type { Conditions } from '@/lib/heat/outlook/series';
import { todaySeries } from '@/lib/heat/site';
import { fmtHour, fmtWbgt, forecastWbgt, peakHour, workRest, type Exposure } from '@/lib/heat/wbgt';
import { Illustration, type IllustrationName } from '../../../illustration';
import { Card, Chip, Num } from '../../../ui';
import { useSite } from '../site/context';
import { WbgtDay } from './wbgt-day';

const TOMORROW = 1;
const KMH_PER_MS = 3.6;
/** Below this global irradiance, W/m², the sun is down or nearly so. */
const DARK_W = 10;
/** Share of sunshine arriving as direct beam: above SUNNY the sky is clear, below CLOUDY it is overcast. */
const SKY = { sunny: 0.6, cloudy: 0.25 } as const;

interface Sky { label: string; art: IllustrationName }

/** The sky from the radiation Open-Meteo reports, so it always agrees with the WBGT it feeds. */
function skyOf(c: Conditions): Sky {
  if (c.solar < DARK_W) return { label: 'Night', art: 'sky-night' };
  const direct = c.direct / c.solar;
  if (direct >= SKY.sunny) return { label: 'Sunny', art: 'sky-sunny' };
  if (direct >= SKY.cloudy) return { label: 'Partly cloudy', art: 'sky-partly-cloudy' };
  return { label: 'Cloudy', art: 'sky-cloudy' };
}

/** `title` is the full name, for the tooltip and screen readers; `label` is the short caption. */
function Reading({ icon: I, value, label, title }: { icon: LucideIcon; value: string; label: string; title: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5" title={title} aria-label={`${title}: ${value}`}>
      <I aria-hidden="true" strokeWidth={1.75} className="size-[18px] flex-none text-muted" />
      <span className="flex min-w-0 flex-col">
        <b className="text-[13.5px] leading-tight font-medium tabular-nums">{value}</b>
        <span className="truncate text-[11.5px] text-muted">{label}</span>
      </span>
    </span>
  );
}

/** WBGT now in one exposure, with the work-rest band it means. */
function NowWbgt({ exposure, value }: { exposure: Exposure; value: number }) {
  const band = workRest(value);
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-md bg-sunk px-3.5 py-3">
      <span className="text-[12px] text-muted">WBGT now in the {exposure}</span>
      <span className="flex items-center justify-between gap-2">
        <Num value={fmtWbgt(value)} unit="°C" className="text-[24px]" />
        <Chip tone={band.tone}>{band.short}</Chip>
      </span>
    </div>
  );
}

/** Site weather from the latest 15-minute conditions, the WBGT they give, today's WBGT by hour and tomorrow's peak. */
export function SiteNow() {
  const { site, series } = useSite();
  const c = site.current;
  const sky = skyOf(c);
  const temps = todaySeries(series, site, 'temp');
  const peak = peakHour(site, TOMORROW);

  return (
    <Card title="Site now" sub={`${site.place} ${fmtClock(site.now)} · conditions at ${c.time.slice(11)}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <Num value={c.temp.toFixed(1)} unit="°C" className="text-[44px]" />
          <span className="text-[13px] text-ink-2">{sky.label} · air temperature</span>
          <span className="text-[12.5px] text-muted tabular-nums">
            Today {Math.min(...temps).toFixed(0)}° to {Math.max(...temps).toFixed(0)}°
          </span>
        </div>
        <Illustration name={sky.art} size="xl" preload className="-my-3 -mr-2" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <NowWbgt exposure="sun" value={c.wbgt.sun} />
        <NowWbgt exposure="shade" value={c.wbgt.shade} />
      </div>
      <WbgtDay values={site.wbgt.sun.slice(0, 24)} now={site.now} label="WBGT in the sun today" />
      <div className="mt-auto grid grid-cols-4 gap-3 rounded-md bg-sunk px-4 py-3 max-compact:grid-cols-2">
        <Reading icon={Droplets} value={`${Math.round(c.rh)}%`} label="Humidity" title="Relative humidity" />
        <Reading icon={Wind} value={`${Math.round(c.wind * KMH_PER_MS)} km/h`} label="Wind" title="Wind speed at 10 m" />
        <Reading icon={Sun} value={`${Math.round(c.solar)} W/m²`} label="Sunshine" title="Solar radiation on flat ground, last 15 minutes" />
        <Reading icon={CloudSun} value={`${fmtWbgt(forecastWbgt(site, peak))}°`} label={`Tmrw ${fmtHour(peak)}`} title="Tomorrow's peak WBGT in the sun" />
      </div>
    </Card>
  );
}
