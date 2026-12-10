import { connection } from 'next/server';
import { decisionInput } from '@/lib/heat/decisions';
import { listDecisions, setDecision } from '@/lib/server/heat/decisions';
import { heatHandler, problem, readJson } from '@/lib/server/heat/route';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Decisions for the plan from ?from=YYYY-MM-DD on (today and tomorrow, as the page asks). */
export const GET = heatHandler(async (request: Request) => {
  await connection();
  const from = new URL(request.url).searchParams.get('from') ?? '';
  if (!DATE.test(from)) return problem(400, 'Ask with ?from=YYYY-MM-DD.');
  return Response.json(listDecisions(from));
});

/** Records the site head's decision on one suggested change: { id: "YYYY-MM-DD|JOB-REF", decision: "yes" | "no" }. */
export const POST = heatHandler(async (request: Request) => {
  const read = await readJson(request);
  if (!read.ok) return read.res;
  const parsed = decisionInput.safeParse(read.body);
  if (!parsed.success) return problem(400, parsed.error.issues[0]?.message ?? 'Invalid decision.');
  return Response.json(setDecision(parsed.data.id, parsed.data.decision));
});
