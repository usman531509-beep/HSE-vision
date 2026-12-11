import { connection } from 'next/server';
import { actionInput } from '@/lib/actions';
import { addAction, listActions } from '@/lib/server/follow-up-actions';
import { handler } from '@/lib/server/route';
import { problem, readJson } from '@/lib/server/validate';

/** Follow-up actions filed from incidents, soonest due first. */
export const GET = handler(async () => {
  // Read from SQLite on every request; without this the list would be frozen at build.
  await connection();
  return Response.json(listActions());
});

/** Files a follow-up action on an incident: { incidentId, title, owner, due: YYYY-MM-DD }. */
export const POST = handler(async (request: Request) => {
  const parsed = actionInput.safeParse(await readJson(request));
  if (!parsed.success) return problem(400, parsed.error.issues[0]?.message ?? 'Check the action and try again.');
  const saved = addAction(parsed.data);
  return saved ? Response.json(saved, { status: 201 }) : problem(404, 'That incident no longer exists.');
}, { write: true });
