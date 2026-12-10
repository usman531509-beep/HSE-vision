import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import { TICK_MS, type History, type Snapshot } from '@/lib/heat/feed';
import { history, snapshot } from '@/lib/heat/gateway';
import { fetchSiteWeather } from '@/lib/heat/outlook/open-meteo';
import type { WeatherSeries } from '@/lib/heat/outlook/series';
import { evaluateAlarms } from '@/lib/server/heat/alarms';
import { recordSimulated, storedHistory, storedSnapshot } from '@/lib/server/heat/live';
import { sensorSource } from '@/lib/server/heat/readings';

const UNAVAILABLE = 'The live weather forecast the sensors follow is unavailable right now.';
/** How often an open stream picks up a newer forecast. The fetch is cached, so this rarely leaves the server. */
const REFRESH_MS = 10 * 60_000;

interface Feed { history: (ms: number) => History; tick: (ms: number) => Snapshot; stop?: () => void }

/** The simulator follows the live forecast, records itself and raises alarms; a real gateway's readings are already stored. */
async function openFeed(): Promise<Feed> {
  if (sensorSource() === 'gateway') return { history: storedHistory, tick: storedSnapshot };
  let weather: WeatherSeries = await fetchSiteWeather();
  // Keep a long-open stream on the latest forecast; a failed refresh keeps the last good one.
  const refresher = setInterval(() => {
    fetchSiteWeather()
      .then((next) => { weather = next; })
      .catch((err: unknown) => console.warn('[heat/stream] forecast refresh failed, keeping the last one:', err));
  }, REFRESH_MS);
  return {
    history: (ms) => history(ms, weather),
    tick: (ms) => {
      const snap = snapshot(ms, weather);
      recordSimulated(snap, ms);
      evaluateAlarms(snap.values, ms).catch((err: unknown) => console.error('[heat/stream] alarm check failed:', err));
      return snap;
    },
    stop: () => clearInterval(refresher),
  };
}

/** Server-Sent Events feed of WBGT readings: one `history` backfill, then a `reading` every tick. */
export async function GET(request: Request): Promise<Response> {
  await connection();
  let feed: Feed;
  try {
    feed = await openFeed();
  } catch (err) {
    unstable_rethrow(err);
    console.error('[heat/stream] cannot start the feed:', err);
    // EventSource treats the failed response as an error and retries on its own.
    return Response.json({ error: UNAVAILABLE }, { status: 502 });
  }

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = (): void => {
    clearInterval(timer);
    feed.stop?.();
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: () => unknown): void => {
        let body: string;
        try {
          body = JSON.stringify(data());
        } catch (err) {
          // The forecast no longer covers today (a refresh kept failing past midnight): end the stream so the browser reconnects and refetches.
          stop();
          console.error('[heat/stream] cannot build a reading:', err);
          controller.error(err);
          return;
        }
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${body}\n\n`));
        } catch (err) {
          // The client went away between ticks; stop producing instead of throwing every 2 s.
          stop();
          console.warn('[heat/stream] closed while sending:', err instanceof Error ? err.message : err);
        }
      };
      send('history', () => feed.history(Date.now()));
      timer = setInterval(() => send('reading', () => feed.tick(Date.now())), TICK_MS);
      request.signal.addEventListener('abort', stop);
    },
    cancel: stop,
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
  });
}
