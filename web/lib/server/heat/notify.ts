/* Heat alarm messages go through the shared sender (../notify.ts). HEAT_ALERT_WEBHOOK comes first, so a site can
   send heat alarms to a different chat from camera alerts; otherwise the common ALERT_WEBHOOK is used. */
import type { Channel } from '../../escalation';
import { channelOf, sendTo, webhookFrom, type Outcome } from '../notify';

export type { Outcome };

const heatWebhook = () => webhookFrom('HEAT_ALERT_WEBHOOK', 'ALERT_WEBHOOK');

export const alertChannel = (): Channel => channelOf(heatWebhook());

export const send = (text: string, detail: Record<string, unknown>): Promise<Outcome> => sendTo(heatWebhook(), 'heat alarm', text, detail);
