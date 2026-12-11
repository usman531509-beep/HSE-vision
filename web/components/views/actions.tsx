'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { actionNo, dayFrom, dueLabel, isLate, LAST_STAGE, type FollowUpAction } from '@/lib/actions';
import { actionsApi } from '@/lib/actions-api';
import { incidentNo } from '@/lib/camera/incidents';
import { SEVERITY } from '@/lib/camera/triage';
import { actionCols, actionNext, actionOwners } from '@/lib/data';
import { openActions, useHse } from '../state';
import { btn, card, Chip, cx, Filters, Foot, link, PageHead, Panel, SEV } from '../ui';

/** One card on the board, from a real action or a sample one. */
interface BoardCard {
  key: string; no: string; title: string; source: string; owner: string; due: string; late: boolean; stage: number;
  chip: ReactNode; sample: boolean; next: () => void;
}

// Sample owners are people; the "Floor team" filter covers the people on the floor.
const FLOOR = /Floor team|Line lead|Shift supervisor/;
const ownedBy = (owner: string, filter: string) => filter === 'Everyone' || owner === filter || (filter === 'Floor team' && FLOOR.test(owner));

export function ActionsView() {
  const { s, set } = useHse();
  const [real, setReal] = useState<FollowUpAction[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Read with the actions, never while rendering: the page is prerendered, and "today" must be the visitor's.
  const [today, setToday] = useState('');

  const load = useCallback(() => {
    setError(null);
    actionsApi.list().then((list) => { setToday(dayFrom(new Date(), 0)); setReal(list); }).catch((err: Error) => setError(`Actions from incidents not loaded: ${err.message}`));
  }, []);
  useEffect(load, [load]);

  const moveReal = async (a: FollowUpAction) => {
    setError(null);
    try {
      const saved = await actionsApi.setStage(a.id, a.stage + 1);
      setReal((list) => list.map((x) => (x.id === saved.id ? saved : x)));
    } catch (err) {
      setError(`Not moved: ${(err as Error).message}`);
    }
  };

  const cards: BoardCard[] = [
    ...real.map((a): BoardCard => ({
      key: `real-${a.id}`, no: actionNo(a.id), title: a.title,
      source: `incident ${incidentNo(a.incidentId)}${a.incidentArea ? ` · ${a.incidentArea}` : ''}`,
      owner: a.owner, due: dueLabel(a.due), late: isLate(a, today), stage: a.stage, sample: false,
      chip: <Chip tone={SEVERITY[a.incidentSeverity].tone}>{SEVERITY[a.incidentSeverity].label}</Chip>,
      next: () => void moveReal(a),
    })),
    ...openActions(s.stage).map((a): BoardCard => ({
      key: a.id, no: a.id, title: a.title, source: a.source, owner: a.owner, due: a.due, late: a.late, stage: a.stage, sample: true,
      chip: <Chip tone={SEV[a.pri]}>{a.pri}</Chip>,
      next: () => set((p) => ({ stage: { ...p.stage, [a.id]: a.stage + 1 } })),
    })),
  ].filter((c) => ownedBy(c.owner, s.owner));

  return (
    <>
      <PageHead
        title="Follow-up actions"
        desc="Corrective and preventive actions. Each has an owner and a due date, and cameras confirm the fix before it closes."
        tools={<Filters label="Filter by owner" options={actionOwners} value={s.owner} onChange={(v) => set({ owner: v })} />}
      />
      <Panel>
        {error ? <p className="text-[13.5px] text-act-ink">{error} <button type="button" className={link} onClick={load}>Try again</button></p> : null}
        <div data-tour="board" className="grid grid-cols-4 items-start gap-4 max-xl:grid-cols-2 max-compact:grid-cols-1">
          {actionCols.map((title, i) => {
            const cs = cards.filter((c) => c.stage === i);
            return (
              <section key={title} aria-label={title} className="flex min-h-[200px] flex-col gap-2">
                <div className="flex h-11 items-center justify-between rounded-[8px] bg-paper pr-1.5 pl-4 text-[13.5px] font-medium ring-1 ring-line">
                  {title}<span className="grid h-8 min-w-8 place-items-center rounded-[8px] bg-ink px-2 text-xs font-semibold text-paper tabular-nums">{cs.length}</span>
                </div>
                {cs.length ? cs.map((c) => <ActionCard key={c.key} c={c} />) : <p className="p-1 text-[12.5px] text-muted">Nothing here.</p>}
              </section>
            );
          })}
        </div>
        <Foot left="Cards marked Example are sample data for the pilot preview. The rest were added from incidents." />
      </Panel>
    </>
  );
}

function ActionCard({ c }: { c: BoardCard }) {
  const initials = c.owner.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <article className={cx(card, 'gap-2.5 p-4')}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs text-soft tabular-nums">
          {c.no}{c.sample ? <Chip tone="off">Example</Chip> : null}
        </span>
        {c.chip}
      </div>
      <b className="text-[13.5px] leading-[1.35] font-medium">{c.title}</b>
      <span className="text-[12.5px] text-muted">From {c.source}</span>
      <div className="flex items-center justify-between gap-2 text-[12.5px] text-ink-2">
        <span className="inline-flex items-center gap-[7px]">
          <span className="grid size-7 place-items-center rounded-[5px] bg-sage text-[10.5px] font-semibold text-ink" aria-hidden="true">{initials}</span>
          {c.owner}
        </span>
        <span className={cx(c.late && 'font-semibold text-act-ink')}>{c.late ? 'Overdue · ' : ''}{c.due}</span>
      </div>
      {c.stage < LAST_STAGE ? (
        <button type="button" className={cx(btn('light', 'sm'), 'w-full')} onClick={c.next}>{actionNext[c.stage]}</button>
      ) : null}
    </article>
  );
}
