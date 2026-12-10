'use client';

import { acclimStatus, fmtMinutes, PLAN_LABEL, stillAcclimatising } from '@/lib/heat/acclimatisation';
import { areas, heatWorkers, type HeatWorker } from '@/lib/heat/data';
import { areaNow, type LiveReadings } from '@/lib/heat/engine';
import { equivalentLoad, NEW_TO_HEAT_MARGIN } from '@/lib/heat/exposure';
import type { SiteForecast } from '@/lib/heat/site';
import { fmtWbgt, workRest } from '@/lib/heat/wbgt';
import { Illustration } from '../../../illustration';
import { Chip, meta } from '../../../ui';
import { useSite } from '../site/context';

/** Their own band: routine (moderate) work in the area now, judged against the unacclimatised limit. */
function bandFor(w: HeatWorker, live: LiveReadings, site: SiteForecast): ReturnType<typeof workRest> {
  const area = areas.find((a) => a.zone === w.area);
  if (!area) throw new Error(`HeatShield worker ${w.name} has an unknown area ${w.area}`);
  return workRest(equivalentLoad(areaNow(area, live, site), { workload: 'Moderate', acclimatised: false }).wbgt);
}

/** Workers still acclimatising: how long they may spend in the heat today, and the stricter work-rest that applies to them. */
export function NewWorkers({ latest }: { latest: LiveReadings }) {
  const { site } = useSite();
  const workers = stillAcclimatising(heatWorkers);
  if (!workers.length) return null;

  return (
    <section aria-labelledby="new-workers" className="flex flex-col gap-2 border-t border-line pt-4">
      <div className="flex items-center gap-3">
        <Illustration name="new-worker" size="sm" />
        <h3 id="new-workers" className="text-[13px] font-medium">New to the heat <span className="block font-normal text-muted">NIOSH acclimatisation plan</span></h3>
      </div>
      <ul className="flex flex-col">
        {workers.map((w) => {
          const st = acclimStatus(w);
          const band = bandFor(w, latest, site);
          return (
            <li key={w.name} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[13.5px] font-medium">{w.name}</b>
                <span className="block truncate text-[12px] text-muted">{PLAN_LABEL[w.plan]} · day {st.day} of {st.days} · {w.area}</span>
              </span>
              <span className="text-right">
                <span className="block text-[12.5px] tabular-nums">Max {fmtMinutes(st.minutes)}</span>
                <span className={meta}>{Math.round(st.share * 100)}% of a shift</span>
              </span>
              <Chip tone={band.tone}>{band.short}</Chip>
            </li>
          );
        })}
      </ul>
      <p className={meta}>Their work-rest uses the unacclimatised limit (ISO 7243), {fmtWbgt(NEW_TO_HEAT_MARGIN)} °C stricter than for the rest of the crew.</p>
    </section>
  );
}
