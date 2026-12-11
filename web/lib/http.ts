/* Browser-side fetch for our own API routes. Every call throws an Error with a readable message on failure. */

/** Words for failures that come back without our JSON message, e.g. from a proxy or the hosting platform. */
function statusMessage(status: number): string {
  if (status === 413) return 'This file is too large to upload.';
  if (status === 404) return 'That item no longer exists. Refresh the page and try again.';
  if (status === 408 || status === 504) return 'The server took too long to answer. Try again.';
  if (status >= 500) return 'Something went wrong on the server. Try again in a moment.';
  return 'The request could not be completed. Refresh the page and try again.';
}

export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store', ...init });
  } catch {
    throw new Error('Could not reach the server. Check that the app is running and try again.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? statusMessage(res.status));
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
