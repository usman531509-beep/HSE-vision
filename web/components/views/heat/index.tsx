'use client';

import { useMemo } from 'react';
import { adviseDay } from '@/lib/heat/advice';
import { DAY_NAMES, type DayIndex } from '@/lib/heat/data';
import { dayLabel } from '@/lib/heat/dates';
import { ACT_FROM, exposureOf, scoreDay, type Cell } from '@/lib/heat/engine';
import { SITE_LOCATION } from '@/lib/heat/outlook/config';
import { fmtWbgt, workRest } from '@/lib/heat/wbgt';
import { BigStat } from '../../figures';
import { useSensorFeed } from '../../heat/use-sensor-feed';
import { useHse } from '../../state';
import { Chip, Foot, PageHead, Panel, segBtn, segWrap } from '../../ui';
import { HeatAgent } from './agent';
import { HeatAlarms } from './alarms';
import { Briefing } from './briefing';
import { Calibration } from './calibration';
import { DataFlow } from './flow';
import { HeatForecast } from './forecast';
import { HeatOutlook } from './outlook';
import { PilotMeasures } from './measures';
import { RiskMap } from './risk-map';
import { SiteProvider, useSite } from './site/context';
import { LiveStatus } from './site/live-status';
import { useLiveSite } from './site/use-site-weather';
import { useDecisions } from './use-decisions';
import { SensorBoard } from './widgets/board';

const twoCols = 'grid grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-(--gutter) max-nav:grid-cols-1';
const HEAD = { title: 'Heat risk', desc: 'Forecasts heat stress per area and shift, and moves work before the heat peaks.' } as const;

/** Where the peak comes from, so a high number is never a mystery: the outdoor forecast plus the area's own heat, or a sensor. */
function peakSource(c: Cell): string {
  if (c.source === 'sensor') return 'Measured by sensor';
  const indoor = exposureOf(c.area) === 'shade';
  return `${indoor ? 'Shade' : 'Sun'} ${fmtWbgt(c.wbgt - c.area.offset)}° + ${fmtWbgt(c.area.offset)}° ${indoor ? 'process heat' : 'reflected heat'}`;
}

/** Every score on the tab comes from the live forecast, so the tab waits for it instead of showing made-up weather. */
export function HeatView() {
  const { live, retry, site } = useLiveSite();
  if (!site) {
    return (
      <>
        <PageHead {...HEAD} />
        <Panel>
          <LiveStatus live={live} retry={retry} loading={`Fetching the live forecast for ${SITE_LOCATION.place}…`} className="min-h-[420px]" />
        </Panel>
      </>
    );
  }
  return (
    <SiteProvider value={site}>
      <HeatBoard />
    </SiteProvider>
  );
}

function HeatBoard() {
  const { s, set } = useHse();
  const { site } = useSite();
  const feed = useSensorFeed();
  const decisions = useDecisions(site.start);
  const grid = useMemo(() => scoreDay(s.heatDay, feed.latest, site), [s.heatDay, feed.latest, site]);
  const advice = useMemo(() => adviseDay(s.heatDay, feed.latest, site), [s.heatDay, feed.latest, site]);

  const ahead = grid.flat().filter((c) => c.time !== 'past');
  // Late in the day every slot can be past; the day's hottest slot still answers "how hot did it get".
  const hottest = (ahead.length ? ahead : grid.flat()).reduce((m, c) => (c.wbgt > m.wbgt ? c : m));
  const atAct = ahead.filter((c) => c.score >= ACT_FROM).length;
  const pending = advice.filter((a) => !decisions.byId[a.id]).length;
  const adopted = advice.filter((a) => decisions.byId[a.id]?.decision === 'yes').length;
  const band = workRest(hottest.wbgt);

  return (
    <>
      <PageHead
        {...HEAD}
        tools={
          <div className={segWrap} role="group" aria-label="Day" data-tour="heat-day">
            {DAY_NAMES.map((name, i) => (
              <button key={name} type="button" className={segBtn} aria-pressed={s.heatDay === i} onClick={() => set({ heatDay: i as DayIndex })}>
                {name} · {dayLabel(site.start, i)}
              </button>
            ))}
          </div>
        }
        aside={
          <div className="flex flex-wrap gap-x-10 gap-y-4" data-tour="heat-stats">
            <BigStat
              value={fmtWbgt(hottest.wbgt)}
              unit="°C"
              label={`Peak WBGT · ${hottest.area.zone}`}
              badge={<><Chip tone={band.tone}>{band.short}</Chip><span className="ml-2 text-[12.5px] text-soft tabular-nums">{peakSource(hottest)}</span></>}
              title={`${band.label}. ${peakSource(hottest)}.`}
            />
            <BigStat value={atAct} label="Area-shifts at Act" badge={<Chip tone={atAct ? 'act' : 'low'}>{atAct ? 'Act' : 'Clear'}</Chip>} />
            <BigStat value={advice.length} label="Jobs to change" badge={pending ? <Chip tone="watch">{pending} to decide</Chip> : undefined} />
          </div>
        }
      />
      <Panel>
        <DataFlow feed={feed} grid={grid} advice={advice} />
        <SensorBoard feed={feed} pending={pending} />
        <div className={twoCols}>
          <HeatAlarms />
          <Calibration />
        </div>
        <HeatOutlook />
        <div className={twoCols}>
          <HeatForecast />
          <PilotMeasures jobs={advice.length} adopted={adopted} />
        </div>
        <RiskMap grid={grid} />
        <div className={twoCols}>
          <Briefing advice={advice} grid={grid} decisions={decisions} />
          <HeatAgent live={feed.latest} />
        </div>
        <Foot
          left={`Pilot preview · live ${SITE_LOCATION.place} forecast · sample jobs · simulated sensor gateway.`}
          right="A qualified person approves every schedule change."
        />
      </Panel>
    </>
  );
}
