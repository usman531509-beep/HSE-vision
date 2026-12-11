import { connection } from 'next/server';
import { attentionNow } from '@/lib/server/attention';
import { handler } from '@/lib/server/route';

/** Open camera incidents, the Triage queue and open heat alarms, for "Needs attention now" on the Overview. */
export const GET = handler(async () => {
  // Read from SQLite on every request; without this the answer would be frozen at build.
  await connection();
  return Response.json(attentionNow());
});
