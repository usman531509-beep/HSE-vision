'use client';

import { useEffect, useMemo, useState } from 'react';
import { OUTLOOK_API } from '@/lib/heat/outlook/config';
import { weatherSeries, type WeatherSeries } from '@/lib/heat/outlook/series';
import { siteForecast } from '@/lib/heat/site';
import { useNow } from '../../../use-now';
import { getJson } from '../api';
import { useAlarmHistory } from '../use-alarm-history';
import type { Site } from './context';

export type LiveState = { state: 'loading' } | { state: 'ready'; series: WeatherSeries } | { state: 'error'; message: string };

export interface SiteWeather {
  live: LiveState;
  retry: () => void;
}

const FALLBACK_ERROR = 'The live forecast could not be loaded.';

const loadLive = (signal: AbortSignal): Promise<WeatherSeries> => getJson(OUTLOOK_API, (v) => weatherSeries.parse(v), signal);

/** The site's live 7-day weather, fetched once for the whole heat tab; `retry` fetches again after a failure. */
export function useSiteWeather(): SiteWeather {
  const [live, setLive] = useState<LiveState>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setLive({ state: 'loading' });
    loadLive(ctl.signal)
      .then((series) => setLive({ state: 'ready', series }))
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        console.error('Heat: live forecast failed', err);
        setLive({ state: 'error', message: err instanceof Error ? err.message : FALLBACK_ERROR });
      });
    return () => ctl.abort();
  }, [attempt]);

  return { live, retry: () => setAttempt((n) => n + 1) };
}

/** The site clock moves in minutes on every card; a half-minute tick keeps "now" and the current shift honest. */
const CLOCK_MS = 30_000;

export interface LiveSite {
  live: LiveState;
  retry: () => void;
  /** Ready once the forecast has loaded and covers today and tomorrow. */
  site: Site | null;
}

/** The live forecast read at the site's current time, re-read every CLOCK_MS so shifts roll over on their own,
    with the past year's heat alarms added for the history part of every score. */
export function useLiveSite(): LiveSite {
  const { live, retry } = useSiteWeather();
  const alarms = useAlarmHistory();
  const now = useNow(CLOCK_MS);
  const series = live.state === 'ready' ? live.series : null;
  const read = useMemo((): { site: Site } | { error: string } | null => {
    if (!series) return null;
    try {
      return { site: { site: { ...siteForecast(series, now), alarms }, series } };
    } catch (err) {
      console.error('Heat: live forecast does not cover today', err);
      return { error: 'The forecast is out of date. Fetch it again.' };
    }
  }, [series, now, alarms]);

  if (read && 'error' in read) return { live: { state: 'error', message: read.error }, retry, site: null };
  return { live, retry, site: read?.site ?? null };
}
