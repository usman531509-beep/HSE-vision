'use client';

import { useCallback, useEffect, useState } from 'react';
import { decisionList, DECISIONS_API, decisionRecord, type Decision, type DecisionRecord } from '@/lib/heat/decisions';
import { getJson, postJson } from './api';

export interface Decisions {
  /** Saved decisions by advice id. */
  byId: Record<string, DecisionRecord>;
  decide: (id: string, decision: Decision) => void;
  /** Set while the list is loading or after a save failed; the page says so instead of pretending it saved. */
  status: { state: 'loading' | 'ready' } | { state: 'error'; message: string };
  /** False when the server only keeps decisions until it restarts. */
  persistent: boolean;
}

/** The site head's decisions on the briefing, saved on the server. A click shows at once and rolls back if the save fails. */
export function useDecisions(fromDate: string): Decisions {
  const [byId, setById] = useState<Record<string, DecisionRecord>>({});
  const [status, setStatus] = useState<Decisions['status']>({ state: 'loading' });
  const [persistent, setPersistent] = useState(true);

  useEffect(() => {
    const ctl = new AbortController();
    getJson(`${DECISIONS_API}?from=${fromDate}`, (v) => decisionList.parse(v), ctl.signal)
      .then((list) => {
        setById(list.decisions);
        setPersistent(list.persistent);
        setStatus({ state: 'ready' });
      })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        console.error('Heat: decisions failed to load', err);
        setStatus({ state: 'error', message: 'Saved decisions could not be loaded.' });
      });
    return () => ctl.abort();
  }, [fromDate]);

  const decide = useCallback((id: string, decision: Decision): void => {
    let before: DecisionRecord | undefined;
    setById((prev) => {
      before = prev[id];
      return { ...prev, [id]: { decision, at: new Date().toISOString() } };
    });
    postJson(DECISIONS_API, { id, decision }, (v) => decisionRecord.parse(v))
      .then((saved) => {
        setById((prev) => ({ ...prev, [id]: saved }));
        setStatus({ state: 'ready' });
      })
      .catch((err: unknown) => {
        console.error('Heat: decision not saved', err);
        setById((prev) => {
          const next = { ...prev };
          if (before) next[id] = before;
          else delete next[id];
          return next;
        });
        setStatus({ state: 'error', message: `Decision not saved: ${err instanceof Error ? err.message : 'network error'}. Try again.` });
      });
  }, []);

  return { byId, decide, status, persistent };
}
