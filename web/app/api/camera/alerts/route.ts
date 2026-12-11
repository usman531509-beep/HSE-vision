import { connection } from 'next/server';
import { checkCameraAlerts, listCameraAlerts } from '@/lib/server/camera-alerts';
import { handler } from '@/lib/server/route';

/** Messages sent about each live camera event, and where they go. Each poll also moves the ladder on, so a step
    falls due even when no new clip arrives. */
export const GET = handler(async (request: Request) => {
  // Reads SQLite and sends messages: request-time only, never prerendered at build.
  await connection();
  await checkCameraAlerts(Date.now(), new URL(request.url).origin);
  return Response.json(listCameraAlerts());
});
