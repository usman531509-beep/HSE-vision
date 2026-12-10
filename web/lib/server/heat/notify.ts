/* Sends an alarm message out. With HEAT_ALERT_WEBHOOK set it POSTs JSON there (a Slack or Teams incoming webhook,
   or an SMS/WhatsApp gateway that accepts one); without it the message is only logged, and the page says so. */
import type { Channel } from '../../heat/alarms';

const TIMEOUT_MS = 5000;

export const alertChannel = (): Channel => (process.env.HEAT_ALERT_WEBHOOK ? 'webhook' : 'log');

export interface Outcome { channel: Channel; status: 'sent' | 'failed' | 'logged'; error?: string }

export async function send(text: string, detail: Record<string, unknown>): Promise<Outcome> {
  const url = process.env.HEAT_ALERT_WEBHOOK;
  if (!url) {
    console.info(`[heat alarm] ${text}`);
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
    console.error('[heat alarm] webhook failed:', error);
    return { channel: 'webhook', status: 'failed', error };
  }
}
