/* What needs someone right now, for the top-bar bell and the sidebar counts. Shared by the server and the page. */
import type { Tone } from './data';

export const NOTIFICATIONS_API = '/api/notifications';

/** A sidebar count: how many, and how urgent. */
export type NavCount = [number, Tone];

export interface NotificationItem {
  kind: 'camera' | 'incident' | 'heat';
  title: string;
  detail: string;
  href: string;
  tone: Tone;
  /** ISO time the oldest thing behind this item started. */
  at: string;
}

/** An alarm that should ring in the app now: a new alert, or one handed up the ladder because nobody acted.
    `key` changes with each step, so every step rings once and no more. */
export interface Ringing {
  key: string;
  kind: 'camera' | 'heat';
  title: string;
  detail: string;
  href: string;
  tone: 'act' | 'watch' | 'low';
  /** ISO time this step was reached. */
  at: string;
  /** Part of "Play an example": never real. */
  example?: boolean;
}

/** Only steps reached this recently ring; older ones are in the bell list already, so opening the app is not a flood. */
export const RING_WINDOW_MS = 60 * 60_000;

export interface NotificationSummary {
  items: NotificationItem[];
  /** Alarms to ring, newest step per alert. */
  ringing: Ringing[];
  /** Live counts for the sidebar, keyed by page id. */
  counts: { triage: NavCount; incidents: NavCount; heat: NavCount };
  /** Real follow-up actions not yet done; the sidebar adds them to the example cards. */
  actions: number;
}

/** "1 camera alert", "3 camera alerts". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
