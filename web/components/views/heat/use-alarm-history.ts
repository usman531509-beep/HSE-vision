'use client';

import { useEffect, useState } from 'react';
import { alarmHistory, HISTORY_API, type AlarmHistory } from '@/lib/heat/history';
import { getJson } from './api';

/** A new alarm only nudges a score by its history part, so a few minutes' lag is fine. */
const REFRESH_MS = 5 * 60_000;

/** The past year's heat alarms per area, re-read every few minutes. Undefined until the first answer: the scores
    then count last summer only, and a failed read is logged and tried again on the next round. */
export function useAlarmHistory(): AlarmHistory | undefined {
  const [history, setHistory] = useState<AlarmHistory>();
  const [round, setRound] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    getJson(HISTORY_API, (v) => alarmHistory.parse(v), ctl.signal)
      .then(setHistory)
      .catch((err: unknown) => {
        if (!ctl.signal.aborted) console.error('Heat: alarm history failed to load', err);
      });
    const t = setTimeout(() => setRound((n) => n + 1), REFRESH_MS);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [round]);

  return history;
}
