import { connection } from 'next/server';
import { getCamera } from '@/lib/server/camera-db';
import { streamOutages } from '@/lib/server/live';
import { problem } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';
import { SERVICE_DOWN } from '@/lib/server/vision';

/** A camera's connection log (FR-A3): each time it stopped sending pictures, newest first. */
export const GET = handler(async (_request: Request, ctx: RouteContext<'/api/cameras/[id]/outages'>) => {
  await connection();
  const { id } = await ctx.params;
  if (!getCamera(id)) return problem(404, `Camera ${id} does not exist.`);
  try {
    return Response.json(await streamOutages(id));
  } catch {
    return problem(503, SERVICE_DOWN);
  }
});
