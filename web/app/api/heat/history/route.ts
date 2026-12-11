import { connection } from 'next/server';
import { HISTORY_DAYS } from '@/lib/heat/history';
import { alarmCountsSince } from '@/lib/server/heat/history';
import { heatHandler } from '@/lib/server/heat/route';

const DAY_MS = 86_400_000;

/** Heat alarms per area over the past HISTORY_DAYS, for the "past incidents" part of each heat-risk score. */
export const GET = heatHandler(async () => {
  await connection();
  return Response.json(alarmCountsSince(new Date(Date.now() - HISTORY_DAYS * DAY_MS).toISOString()));
});
