import { connection } from 'next/server';
import { maskStreamUrl } from '@/lib/camera/stream';
import { listAll } from '@/lib/server/camera-db';
import { handler } from '@/lib/server/route';

/** Everything the camera pages need in one call: cameras, zones, videos with tracks, and review decisions. */
export const GET = handler(async () => {
  // The SQLite driver is synchronous, so mark this as request-time or it would be frozen at build.
  await connection();
  const all = listAll();
  // DVR passwords stay on the server.
  return Response.json({ ...all, cameras: all.cameras.map((c) => ({ ...c, streamUrl: maskStreamUrl(c.streamUrl) })) });
});
