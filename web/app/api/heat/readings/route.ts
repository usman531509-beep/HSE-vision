import { createHash, timingSafeEqual } from 'node:crypto';
import { OFFLINE_AFTER_MS, readingsBatch } from '@/lib/heat/readings';
import { evaluateAlarms } from '@/lib/server/heat/alarms';
import { latestValues, recordReadings } from '@/lib/server/heat/readings';
import { heatHandler, problem, readJson } from '@/lib/server/heat/route';

const digest = (s: string): Buffer => createHash('sha256').update(s).digest();

/** Bearer-key check in constant time, so the key cannot be guessed a character at a time from response timing. */
function authorised(request: Request, key: string): boolean {
  const given = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';
  return timingSafeEqual(digest(given), digest(key));
}

/**
 * Sensor gateway ingest: POST { readings: [{ sensor, at, wbgt }] } with "Authorization: Bearer <HEAT_INGEST_KEY>".
 * Repeats are ignored, so a gateway can resend after a dropped connection. New readings are checked for heat alarms.
 */
export const POST = heatHandler(async (request: Request) => {
  const key = process.env.HEAT_INGEST_KEY;
  if (!key) return problem(503, 'Sensor ingest is off. Set HEAT_INGEST_KEY on the server to turn it on.');
  if (!authorised(request, key)) return problem(401, 'Missing or wrong gateway key.');
  const read = await readJson(request);
  if (!read.ok) return read.res;
  const parsed = readingsBatch.safeParse(read.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return problem(400, issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid readings.');
  }
  const added = recordReadings(parsed.data.readings, 'gateway');
  const now = Date.now();
  await evaluateAlarms(latestValues(new Date(now - OFFLINE_AFTER_MS).toISOString()), now);
  return Response.json({ received: parsed.data.readings.length, added }, { status: 202 });
});
