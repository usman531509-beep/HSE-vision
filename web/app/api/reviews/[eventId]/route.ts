import { eventCamera, setReview } from '@/lib/server/camera-db';
import { parseReview, problem, readJson } from '@/lib/server/validate';
import { syncIncident } from '@/lib/server/incidents';
import { handler } from '@/lib/server/route';

/** Records a reviewer's decision on an event (FR-D3): accept, reject with a reason, escalate, merge into another event
    of the same camera, reclassify, or back to needs review. Accepting or escalating a live event files its HSE
    incident, and undoing removes one nobody has started on (FR-D6). */
export const PUT = handler(async (request: Request, ctx: RouteContext<'/api/reviews/[eventId]'>) => {
  const { eventId } = await ctx.params;
  const camera = eventCamera(eventId);
  if (!camera) return problem(404, 'That event does not exist.');
  const parsed = parseReview(await readJson(request));
  if (!parsed.ok) return problem(400, parsed.error);
  const into = parsed.value.mergedInto;
  if (into && (into === eventId || eventCamera(into) !== camera)) return problem(400, 'Merge into a different event of the same camera.');
  const saved = setReview(eventId, parsed.value);
  syncIncident(eventId, saved);
  return Response.json({ eventId, ...saved });
}, { write: true });
