import { setRuleMode } from '@/lib/server/rule-modes-db';
import { parseRuleMode, problem, readJson } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** Puts a use case live or in shadow mode (FR-C4). Takes effect at once for every event of that rule, past ones too;
    incidents already filed stay. */
export const PUT = handler(async (request: Request, ctx: RouteContext<'/api/rules/[type]'>) => {
  const { type } = await ctx.params;
  const parsed = parseRuleMode(type, await readJson(request));
  if (!parsed.ok) return problem(400, parsed.error);
  return Response.json({ type: parsed.value.type, mode: setRuleMode(parsed.value.type, parsed.value.mode) });
}, { write: true });
