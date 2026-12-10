/* JSON calls from the heat tab to the app's own API: one place that turns a failed reply into the server's own
   message, and checks every reply against its schema before the page trusts it. */

const errorOf = (body: unknown, status: number): string =>
  typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : `Server answered ${status}`;

async function call<T>(url: string, parse: (v: unknown) => T, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body: unknown = await res.json();
  if (!res.ok) throw new Error(errorOf(body, res.status));
  return parse(body);
}

export const getJson = <T>(url: string, parse: (v: unknown) => T, signal?: AbortSignal): Promise<T> => call(url, parse, { signal });

export const postJson = <T>(url: string, body: unknown, parse: (v: unknown) => T): Promise<T> =>
  call(url, parse, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
