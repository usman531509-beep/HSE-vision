/* Wraps every heat API handler: one JSON error shape, and unexpected crashes become a readable message
   instead of a bare 500 page. Next's own control-flow signals pass through. */
import { unstable_rethrow } from 'next/navigation';

const CRASH_MESSAGE = 'Something went wrong on the server. Try again in a moment.';

export const problem = (status: number, error: string): Response => Response.json({ error }, { status });

export function heatHandler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      unstable_rethrow(err);
      console.error('[heat api] unexpected error:', err);
      return problem(500, CRASH_MESSAGE);
    }
  };
}

/** The request body as JSON, or a 400 to send back. */
export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; res: Response }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, res: problem(400, 'Send the body as JSON.') };
  }
}
