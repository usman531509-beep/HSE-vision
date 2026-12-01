import { connection } from 'next/server';
import { listIncidents } from '@/lib/server/incidents';
import { handler } from '@/lib/server/route';

/** HSE incidents filed from accepted camera events (FR-D6), newest first. */
export const GET = handler(async () => {
  // Read from SQLite on every request; without this the list would be frozen at build.
  await connection();
  return Response.json(listIncidents());
});
