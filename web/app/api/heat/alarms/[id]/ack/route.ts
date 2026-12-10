import { ackInput } from '@/lib/heat/alarms';
import { ackAlarm } from '@/lib/server/heat/alarms';
import { heatHandler, problem, readJson } from '@/lib/server/heat/route';

/** Acknowledges an alarm, which stops its escalation: { by: "name" }. */
export const POST = heatHandler(async (request: Request, ctx: RouteContext<'/api/heat/alarms/[id]/ack'>) => {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1) return problem(400, 'Alarm id must be a whole number.');
  const read = await readJson(request);
  if (!read.ok) return read.res;
  const parsed = ackInput.safeParse(read.body);
  if (!parsed.success) return problem(400, parsed.error.issues[0]?.message ?? 'Invalid acknowledgement.');
  const result = ackAlarm(id, parsed.data.by);
  if (result === 'missing') return problem(404, 'No such alarm.');
  if (result === 'already') return problem(409, 'Someone has already acknowledged this alarm.');
  return Response.json({ ok: true });
});
