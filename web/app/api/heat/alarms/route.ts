import { connection } from 'next/server';
import { listAlarms } from '@/lib/server/heat/alarms';
import { heatHandler } from '@/lib/server/heat/route';

/** Open heat alarms and the last day's, each with who was told and when. */
export const GET = heatHandler(async () => {
  await connection();
  return Response.json(listAlarms());
});
