/* Camera alert messages: who is told about a live camera event nobody has decided on, and when. The same people as
   the heat ladder, timed by the event's response time (triage.ts): the area supervisor at once, the site HSE officer
   when the response time runs out, the plant manager at twice it. Any decision in Triage stops it. Pure, shared by
   the server (which sends) and the Triage page (which shows it). */
import { ROLES, type Channel, type MessageStatus } from '../escalation';
import { RULE_MODE } from './rule-modes';
import { isOpen, raisedAt, needsResponse, SEVERITY, severityOf } from './triage';
import type { CameraEvent, Video } from './types';

export const ALERTS_API = '/api/camera/alerts';
/** How often the Triage page asks; it also moves the ladder on when no new clip arrives. */
export const ALERTS_POLL_MS = 30_000;

/** Live clips are stored under this id prefix by lib/server/live.ts; uploads and samples are not. */
export const isLiveClip = (videoId: string): boolean => videoId.startsWith('live-');

/** Events older than this get no messages. The ladder is over within two response times (2 h at most), so anything
    older is history; without this cut-off, turning the feature on would message every old open event at once. */
export const ALERT_MAX_AGE_MS = 24 * 3_600_000;

/** Each step's delay, in response times. */
const STEP_AFTER = [0, 1, 2] as const;

export interface AlertStep { level: number; role: string; short: string; at: number }

/** Only open, live-mode events from live cameras alert: shadow rules and recorded uploads never message anyone. */
export const alertable = (e: CameraEvent): boolean => needsResponse(e) && isLiveClip(e.videoId);

/** The three steps for this event, with when each falls due (epoch ms). */
export function alertSteps(e: CameraEvent, video: Video | undefined): AlertStep[] {
  const start = raisedAt(e, video);
  const respondMs = SEVERITY[severityOf(e.type)].respondMin * 60_000;
  return ROLES.map((r, level) => ({ level, role: r.role, short: r.short, at: start + STEP_AFTER[level] * respondMs }));
}

const inWindow = (e: CameraEvent, video: Video | undefined, now: number) => now - raisedAt(e, video) <= ALERT_MAX_AGE_MS;

/** Steps due by `now` and not yet sent, lowest first. A late check sends every missed step, as heat does. */
export function dueSteps(e: CameraEvent, video: Video | undefined, now: number, sent: ReadonlySet<number>): AlertStep[] {
  if (!alertable(e) || !inWindow(e, video, now)) return [];
  return alertSteps(e, video).filter((s) => s.at <= now && !sent.has(s.level));
}

/** The next step still to come, or undefined when the ladder is over or stopped. */
export function nextStep(e: CameraEvent, video: Video | undefined, now: number): AlertStep | undefined {
  if (!alertable(e) || !inWindow(e, video, now)) return undefined;
  return alertSteps(e, video).find((s) => s.at > now);
}

/** Why an event has no messages, in plain words, so a quiet "Alarm" row never looks like a fault. Undefined when it
    should have some (or will within one check). */
export function silentReason(e: CameraEvent, video: Video | undefined, now: number): string | undefined {
  if (e.shadow) return `None. This rule is set to ${RULE_MODE.shadow.label} in Camera setup, so it records alerts but never messages anyone.`;
  if (!isLiveClip(e.videoId)) return 'None. Messages are for live cameras; this came from a recorded video.';
  if (!isOpen(e)) return 'None. It was decided before anyone needed telling.';
  if (!inWindow(e, video, now)) return 'None. Only alerts from the last day are messaged, and this one is older.';
  return undefined;
}

/** One message sent about an event, as the Triage page sees it. */
export interface AlertMessage { level: number; role: string; status: MessageStatus; sentAt: string }

export interface AlertsList {
  /** Where messages go: the team chat, or only the server log when no link is set. */
  channel: Channel;
  /** Messages per event id, lowest level first. */
  messages: Record<string, AlertMessage[]>;
}

/** The short name for a role, for tight lines. */
export const shortRole = (role: string): string => ROLES.find((r) => r.role === role)?.short ?? role;

/** The message text: plain enough to read on a phone, and says who it is for, since a team chat is shared. */
export function alertText(a: { role: string; level: number; place: string; label: string; severity: string; link: string }): string {
  const lead = a.level ? `For the ${a.role}, nobody has checked this yet` : `For the ${a.role}`;
  return `${lead}. Camera alert at ${a.place}: ${a.label} (${a.severity}). Please check Triage: ${a.link}`;
}
