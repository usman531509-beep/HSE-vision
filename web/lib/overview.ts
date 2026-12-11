/* "Needs attention now" on the Overview: what is open across cameras and heat sensors, from the real databases.
   Shared by the server (lib/server/attention.ts) and the page. */
import type { Incident } from './camera/types';
import type { Alarm } from './heat/alarms';

export const ATTENTION_API = '/api/overview/attention';
/** Newest open incidents listed by name; the rest are counted. */
export const ATTENTION_INCIDENTS = 3;

export interface Attention {
  /** Camera incidents not yet closed, newest first, at most ATTENTION_INCIDENTS. */
  incidents: Incident[];
  /** All camera incidents not yet closed. */
  openIncidents: number;
  /** Live camera events nobody has decided on yet: the Triage queue. */
  triage: number;
  /** Heat alarms still open (reading not yet back under the line), newest first. */
  heatAlarms: Alarm[];
}

export const isQuiet = (a: Attention): boolean => !a.openIncidents && !a.triage && !a.heatAlarms.length;
