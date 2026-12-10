'use client';

import { Box, ChevronDown, Flame, Sun, Wrench, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ADVISE_FROM, type Advice } from '@/lib/heat/advice';
import { BRIEFING_SENT, type JobKind } from '@/lib/heat/data';
import type { Decision } from '@/lib/heat/decisions';
import { dayLabel } from '@/lib/heat/dates';
import { ACT_FROM, type Cell } from '@/lib/heat/engine';
import { fmtDelta, type Load } from '@/lib/heat/exposure';
import { refId, refTitle } from '@/lib/heat/refs';
import { fmtWbgt } from '@/lib/heat/wbgt';
import { TINT } from '../../figures';
import { IllustratedNote, Illustration } from '../../illustration';
import { useHse } from '../../state';
import { btn, Card, Chip, cx, Icon, lvl, meta, TEXT } from '../../ui';
import { ScorePill } from './score-pill';
import { useSite } from './site/context';
import type { Decisions } from './use-decisions';

const DECIDED = { yes: ['low', 'Approved'], no: ['info', 'Kept'] } as const;
const KIND_ICON: Record<JobKind, LucideIcon> = { 'Hot work': Flame, 'Confined space': Box, Outdoor: Sun };
/** Small status pill: dark when a change waits, grey when the job only needs a rest cycle. */
const pill = 'rounded-full px-2 py-px text-[11px] font-medium';

/** Why this crew's limit differs from the bare reading: "Heavy work +1.6° · Double-layer coveralls +3.0° = 30.4 °C for this crew". */
function LoadLine({ load }: { load: Load }) {
  return (
    <p className="flex basis-full items-center gap-2.5 rounded-md bg-sunk px-3 py-2 text-[12px] text-ink-2">
      <Illustration name="ppe-load" size="xs" />
      <span>
        {load.parts.map((p) => `${p.label} ${fmtDelta(p.delta)}`).join(' · ')}
        <span className="text-muted"> = {fmtWbgt(load.wbgt)} °C for this crew at the peak</span>
      </span>
    </p>
  );
}

/** One job: a compact row that opens to show the change and the decision buttons. */
function Row({ a, open, onToggle, decision, onDecide }: {
  a: Advice; open: boolean; onToggle: () => void; decision?: Decision; onDecide: (d: Decision) => void;
}) {
  const I = a.job.kind ? KIND_ICON[a.job.kind] : Wrench;
  const l = lvl(a.from.score);
  const panel = `brief-${a.id}`;
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panel} className="flex w-full items-center gap-3.5 py-3 text-left">
        <span className={cx('grid size-11 flex-none place-items-center rounded-md', TINT[l])}>
          <I aria-hidden="true" strokeWidth={1.75} className={cx('size-5', TEXT[l])} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <b className="truncate text-[14px] font-medium">{a.title}</b>
            {decision ? <Chip tone={DECIDED[decision][0]}>{DECIDED[decision][1]}</Chip>
              : <span className={cx(pill, a.to ? 'bg-ink text-paper' : 'bg-sunk text-ink-2')}>{a.to ? 'Move' : 'Rest'}</span>}
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-muted">{[refId(a.job.ref), a.job.area].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="grid size-9 flex-none place-items-center rounded-full bg-sunk">
          <ChevronDown aria-hidden="true" strokeWidth={1.75} className={cx('size-4 transition-transform duration-200 ease-out', open && 'rotate-180')} />
        </span>
      </button>
      {open ? (
        <div id={panel} className="flex flex-wrap items-center justify-between gap-3 pb-4 pl-[58px]">
          <div className="flex flex-wrap items-center gap-2">
            <ScorePill score={a.from.score} caption={a.from.label} />
            {a.to ? (
              <>
                <Icon name="send" className="size-4 text-muted" />
                <ScorePill score={a.to.score} caption={a.to.label} />
              </>
            ) : (
              <Chip tone="watch">{a.rest} rest</Chip>
            )}
            {a.care ? <span className="text-[12px] text-ink-2">{a.care}</span> : null}
          </div>
          {decision ? null : (
            <div className="flex gap-2">
              <button type="button" className={btn('light', 'sm')} onClick={() => onDecide('no')}>Decline</button>
              <button type="button" className={btn('dark', 'sm')} onClick={() => onDecide('yes')}>Approve</button>
            </div>
          )}
          {a.load ? <LoadLine load={a.load} /> : null}
        </div>
      ) : null}
    </li>
  );
}

/** Nothing to change: still show the day's planned jobs and their scores, so "all clear" can be checked, not just trusted. */
function ClearDay({ grid }: { grid: Cell[][] }) {
  const cells = grid.flat().filter((c) => c.jobs.length);
  const planned = cells.flatMap((c) => c.jobs.map((job) => ({ job, cell: c })));
  if (!planned.length) return <IllustratedNote name="briefing-clear">No jobs are planned for this day.</IllustratedNote>;
  return (
    <>
      <div className="flex items-center gap-4 rounded-md bg-sunk px-4 py-3">
        <Illustration name="briefing-clear" size="md" />
        <p className="text-[13.5px]">No planned job needs a change: all {planned.length} score under {ADVISE_FROM}.</p>
      </div>
      <ul className="-my-1 flex flex-col">
        {planned.map(({ job, cell }) => {
          const I = job.kind ? KIND_ICON[job.kind] : Wrench;
          return (
            <li key={job.ref} className="flex items-center gap-3.5 border-t border-line py-3 first:border-t-0">
              <span className="grid size-11 flex-none place-items-center rounded-md bg-sunk">
                <I aria-hidden="true" strokeWidth={1.75} className="size-5 text-ink-2" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[14px] font-medium">{refTitle(job.ref)}</b>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted">{[refId(job.ref), job.area].filter(Boolean).join(' · ')}</span>
              </span>
              <ScorePill score={cell.score} caption={`Shift ${job.shift} · ${job.start}`} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Output 1: the morning briefing. The engine suggests; the site head decides each change. */
export function Briefing({ advice, grid, decisions }: { advice: Advice[]; grid: Cell[][]; decisions: Decisions }) {
  const { s } = useHse();
  const { site } = useSite();
  const date = dayLabel(site.start, s.heatDay);
  const atRisk = new Set(grid.flat().filter((c) => c.time !== 'past' && c.score >= ACT_FROM).map((c) => c.area.zone)).size;
  // The first job still waiting opens by default; after that the user decides what is open.
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const open = openId === undefined ? advice.find((a) => !decisions.byId[a.id])?.id ?? null : openId;

  return (
    <Card
      id="briefing"
      tour="heat-briefing"
      title="Heat briefing"
      sub={`${date} · ${s.heatDay === 0 ? 'sent' : 'draft for'} ${BRIEFING_SENT}`}
      extra={<Chip tone={atRisk ? 'act' : 'low'}>{atRisk ? `${atRisk} areas at risk` : 'All clear'}</Chip>}
    >
      {advice.length ? (
        <ul className="-my-3 flex flex-col">
          {advice.map((a) => (
            <Row
              key={a.id}
              a={a}
              open={open === a.id}
              onToggle={() => setOpenId(open === a.id ? null : a.id)}
              decision={decisions.byId[a.id]?.decision}
              onDecide={(d) => decisions.decide(a.id, d)}
            />
          ))}
        </ul>
      ) : (
        <ClearDay grid={grid} />
      )}
      {decisions.status.state === 'error' ? <p role="alert" className="text-[12.5px] text-act-ink">{decisions.status.message}</p> : null}
      {decisions.persistent ? null : <p className={meta}>This server keeps decisions in memory only; they reset when it restarts.</p>}
    </Card>
  );
}
