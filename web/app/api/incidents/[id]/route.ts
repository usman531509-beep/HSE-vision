import { setIncidentStatus } from '@/lib/server/incidents';
import { parseIncidentStatus, problem, readJson } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** Moves an incident to open, investigating or closed. Once it is not open, undoing the event's decision keeps it. */
export const PATCH = handler(async (request: Request, ctx: RouteContext<'/api/incidents/[id]'>) => {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return problem(404, 'That incident does not exist.');
  const parsed = parseIncidentStatus(await readJson(request));
  if (!parsed.ok) return problem(400, parsed.error);
  const saved = setIncidentStatus(id, parsed.value);
  return saved ? Response.json(saved) : problem(404, 'That incident does not exist.');
}, { write: true });
