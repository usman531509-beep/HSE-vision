/* Sends an alert message out, for heat alarms and camera alerts alike. With a webhook link it POSTs JSON there (a
   Slack or Teams incoming webhook, or an SMS/WhatsApp gateway that accepts one); without one the message is only
   logged, and the page says so. Server-only. */
import type { Channel, MessageStatus } from '../escalation';

const TIMEOUT_MS = 5000;

export interface Outcome { channel: Channel; status: MessageStatus; error?: string }

/** The first webhook link set among these environment variables. `||` so an empty value counts as unset. */
export const webhookFrom = (...names: string[]): string | undefined => names.map((n) => process.env[n]).find((v) => v) || undefined;

export const channelOf = (url: string | undefined): Channel => (url ? 'webhook' : 'log');

/** `tag` labels the server log lines, e.g. "heat alarm". */
export async function sendTo(url: string | undefined, tag: string, text: string, detail: Record<string, unknown>): Promise<Outcome> {
  if (!url) {
    console.info(`[${tag}] ${text}`);
    return { channel: 'log', status: 'logged' };
  }
  try {
    // "text" is the field Slack and Teams incoming webhooks read; the rest is for gateways that want structure.
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, ...detail }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`webhook answered ${res.status}`);
    return { channel: 'webhook', status: 'sent' };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[${tag}] webhook failed:`, error);
    return { channel: 'webhook', status: 'failed', error };
  }
}
