import { connection } from 'next/server';
import { checkCameraAlerts } from '@/lib/server/camera-alerts';
import { notificationSummary } from '@/lib/server/notifications';
import { handler } from '@/lib/server/route';

/** What needs someone right now, for the top-bar bell and the sidebar counts. */
export const GET = handler(async (request: Request) => {
  // Read from SQLite on every request; without this the summary would be frozen at build.
  await connection();
  // The bell polls from every page, so this keeps the camera alert ladder moving even when nobody has Triage open.
  // Not awaited: a slow chat link must not hold up the bell.
  checkCameraAlerts(Date.now(), new URL(request.url).origin).catch((err) => console.error('[camera alerts] check failed:', err));
  return Response.json(notificationSummary());
});
