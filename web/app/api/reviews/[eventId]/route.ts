import { eventCamera, setReview } from '@/lib/server/camera-db';
import { parseReview, problem, readJson } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** Records a reviewer's decision on an event (FR-D3): accept, reject with a reason, escalate, merge into another event
    of the same camera, reclassify, or back to needs review. */
export const PUT = handler(async (request: Request, ctx: RouteContext<'/api/reviews/[eventId]'>) => {
  const { eventId } = await ctx.params;
  const camera = eventCamera(eventId);
  if (!camera) return problem(404, 'That event does not exist.');
  const parsed = parseReview(await readJson(request));
  if (!parsed.ok) return problem(400, parsed.error);
  const into = parsed.value.mergedInto;
  if (into && (into === eventId || eventCamera(into) !== camera)) return problem(400, 'Merge into a different event of the same camera.');
  return Response.json({ eventId, ...setReview(eventId, parsed.value) });
}, { write: true });
