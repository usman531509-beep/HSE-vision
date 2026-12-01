import { connection } from 'next/server';
import { buildTrainingExport } from '@/lib/server/training-export';
import { parseTrainingQuery, problem } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** Reviewed events as a YOLO training set (FR-D5), as a zip download.
    ?decision=all|positive|negative&from=YYYY-MM-DD&to=YYYY-MM-DD filters by decision and decision date. */
export const GET = handler(async (request: Request) => {
  await connection();
  const parsed = parseTrainingQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return problem(400, parsed.error);
  const out = await buildTrainingExport(parsed.value);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(out.zip), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="hse-training-${stamp}.zip"`,
      'Cache-Control': 'no-store',
      'X-Exported': String(out.exported),
      'X-Skipped': String(out.skipped),
    },
  });
});
