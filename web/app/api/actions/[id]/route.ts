import { stageInput } from '@/lib/actions';
import { setActionStage } from '@/lib/server/follow-up-actions';
import { handler } from '@/lib/server/route';
import { problem, readJson } from '@/lib/server/validate';

/** Moves a follow-up action to another step on the board: { stage: 0..3 }. */
export const PATCH = handler(async (request: Request, ctx: RouteContext<'/api/actions/[id]'>) => {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return problem(404, 'That action does not exist.');
  const parsed = stageInput.safeParse(await readJson(request));
  if (!parsed.success) return problem(400, parsed.error.issues[0]?.message ?? 'Unknown step.');
  const saved = setActionStage(id, parsed.data.stage);
  return saved ? Response.json(saved) : problem(404, 'That action does not exist.');
}, { write: true });
