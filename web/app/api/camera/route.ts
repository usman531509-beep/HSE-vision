import { connection } from 'next/server';
import { maskStreamUrl } from '@/lib/camera/stream';
import { listAll } from '@/lib/server/camera-db';
import { listRuleModes } from '@/lib/server/rule-modes-db';
import { handler } from '@/lib/server/route';

/** Everything the camera pages need in one call: cameras, zones, videos with tracks, review decisions and rule modes. */
export const GET = handler(async () => {
  // The SQLite driver is synchronous, so mark this as request-time or it would be frozen at build.
  await connection();
  const all = listAll();
  // DVR passwords stay on the server.
  return Response.json({ ...all, modes: listRuleModes(), cameras: all.cameras.map((c) => ({ ...c, streamUrl: maskStreamUrl(c.streamUrl) })) });
});
