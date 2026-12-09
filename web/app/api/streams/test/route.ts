import { parseStreamSource, unmaskStreamUrl } from '@/lib/camera/stream';
import { failureText } from '@/lib/camera/stream-failures';
import { getCamera } from '@/lib/server/camera-db';
import { testStream } from '@/lib/server/live';
import { parseStreamUrl, problem, readJson } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** "Test connection" in Camera setup: connects to a stream address once and answers with
    one picture from it, or why there is none in words for the person setting it up.
    With `cameraId`, a masked password is taken from that camera's saved address. */
export const POST = handler(async (request: Request) => {
  const body = (await readJson(request)) as { url?: unknown; cameraId?: unknown } | undefined;
  const stored = typeof body?.cameraId === 'string' ? getCamera(body.cameraId)?.streamUrl ?? '' : '';
  const parsed = parseStreamUrl(typeof body?.url === 'string' ? unmaskStreamUrl(body.url.trim(), stored) : undefined);
  if (!parsed.ok) return problem(400, parsed.error);
  if (!parsed.value) return problem(400, 'Enter a stream address to test.');
  const result = await testStream(parsed.value);
  if (result.ok) return Response.json(result);
  return problem(422, 'reason' in result ? failureText(result.reason, parseStreamSource(parsed.value)) : result.error);
}, { write: true });
