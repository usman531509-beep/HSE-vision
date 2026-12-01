import { connection } from 'next/server';
import { discoverCameras } from '@/lib/server/discover';
import { problem } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** "Find cameras on this network" in Camera setup: ONVIF cameras, DVRs and NVRs the vision service can see (FR-A1). */
export const GET = handler(async () => {
  // Runs at request time only: a probe at build time would bake in whatever answered then.
  await connection();
  const result = await discoverCameras();
  return result.ok ? Response.json(result.devices) : problem(502, result.error);
});
