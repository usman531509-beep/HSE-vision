'use client';

import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { alarmAckUrl, alarmList, ALARMS_API, type AlarmList } from '@/lib/heat/alarms';
import { getJson, postJson } from './api';

/** The ladder moves in minutes; ten seconds keeps a new alarm and an escalation close to real time without hammering the server. */
const POLL_MS = 10_000;
const ackReply = z.object({ ok: z.literal(true) });

export interface Alarms {
  list: AlarmList | null;
  error: string | null;
  ack: (id: number, by: string) => Promise<void>;
}

/** Heat alarms from the server, polled, with acknowledge. An ack error is thrown back to the form that sent it. */
export function useAlarms(): Alarms {
  const [list, setList] = useState<AlarmList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    getJson(ALARMS_API, (v) => alarmList.parse(v), ctl.signal)
      .then((l) => { setList(l); setError(null); })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        console.error('Heat: alarms failed to load', err);
        setError('Alarms could not be loaded. Retrying.');
      });
    const t = setTimeout(() => setTick((n) => n + 1), POLL_MS);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [tick]);

  const ack = useCallback(async (id: number, by: string): Promise<void> => {
    await postJson(alarmAckUrl(id), { by }, (v) => ackReply.parse(v));
    setTick((n) => n + 1);
  }, []);

  return { list, error, ack };
}
