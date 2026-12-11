/* Camera alert messages on the server: walks open live events up the ladder in lib/camera/alerts.ts and records every
   message in alert_messages (one row per event and level). Checked after each live clip is imported and whenever
   the Triage page polls, so a step falls due at the latest one poll late. Server-only. */
import { alertable, alertSteps, alertText, dueSteps, isLiveClip, ALERT_MAX_AGE_MS, type AlertsList, type AlertMessage } from '../camera/alerts';
import { eventDef } from '../camera/labels';
import { withDecision } from '../camera/decided';
import { SEVERITY, severityOf } from '../camera/triage';
import type { CameraEvent, Video } from '../camera/types';
import { MESSAGE_STATUSES, type MessageStatus } from '../escalation';
import { hrefOf } from '../pages';
import { RING_WINDOW_MS, type Ringing } from '../notifications';
import { cameraDb, getCamera, getEvent, getVideo, isReadOnly, listReviews, type Row } from './camera-db';
import { channelOf, sendTo, webhookFrom } from './notify';
import { listRuleModes } from './rule-modes-db';
import { appUrl } from './vision';

/** ALERT_WEBHOOK first; a site that only set up heat alarms gets camera alerts in the same chat. */
const cameraWebhook = () => webhookFrom('ALERT_WEBHOOK', 'HEAT_ALERT_WEBHOOK');
export const cameraAlertChannel = () => channelOf(cameraWebhook());

/** A row claimed before its message goes out, so two checks at once never send the same step twice. */
const SENDING = 'sending';

interface Candidate { event: CameraEvent; video: Video | undefined }

/** Live-clip events of the alert window, with their decisions and modes applied as the camera pages do. */
function recentLiveEvents(now: number): Candidate[] {
  const since = new Date(now - ALERT_MAX_AGE_MS).toISOString();
  const rows = cameraDb().prepare('SELECT e.id, e.video_id FROM events e JOIN videos v ON v.id = e.video_id WHERE v.created_at >= ?').all(since) as Row[];
  const reviews = listReviews();
  const modes = listRuleModes();
  const videos = new Map<string, Video | undefined>();
  const out: Candidate[] = [];
  for (const r of rows) {
    if (!isLiveClip(String(r.video_id))) continue;
    const stored = getEvent(String(r.id));
    if (!stored) continue;
    const event = withDecision(stored, reviews[stored.id], modes);
    if (!videos.has(stored.videoId)) videos.set(stored.videoId, getVideo(stored.videoId));
    out.push({ event, video: videos.get(stored.videoId) });
  }
  return out;
}

const sentLevels = (eventId: string): Set<number> =>
  new Set((cameraDb().prepare('SELECT level FROM alert_messages WHERE event_id = ?').all(eventId) as Row[]).map((r) => Number(r.level)));

/** Sends every step that is due and not yet sent. `origin` is the address this app was reached on, for the link. */
export async function checkCameraAlerts(now: number, origin: string): Promise<void> {
  // The read-only preview has no live cameras, and anything it recorded would be lost anyway.
  if (isReadOnly()) return;
  const db = cameraDb();
  const claim = db.prepare('INSERT OR IGNORE INTO alert_messages (event_id, level, role, channel, status, sent_at) VALUES (?, ?, ?, ?, ?, ?)');
  const pending: { eventId: string; level: number; role: string; text: string; detail: Record<string, unknown> }[] = [];
  const stamp = new Date(now).toISOString();
  for (const { event, video } of recentLiveEvents(now)) {
    for (const step of dueSteps(event, video, now, sentLevels(event.id))) {
      // The driver is synchronous, so check-then-claim cannot interleave with another check.
      if (claim.run(event.id, step.level, step.role, channelOf(cameraWebhook()), SENDING, stamp).changes === 0) continue;
      const camera = getCamera(event.cameraId);
      const place = camera?.area || camera?.name || event.cameraId;
      const label = eventDef(event.type).label;
      const severity = SEVERITY[severityOf(event.type)].label;
      const link = `${appUrl(origin)}${hrefOf('triage')}?event=${encodeURIComponent(event.id)}`;
      pending.push({
        eventId: event.id, level: step.level, role: step.role,
        text: alertText({ role: step.role, level: step.level, place, label, severity, link }),
        detail: { event: event.id, camera: event.cameraId, place, type: event.type, severity, level: step.level, link },
      });
    }
  }

  // Messages go out after the claims: a slow webhook must not hold up the check.
  const record = db.prepare('UPDATE alert_messages SET channel = ?, status = ?, sent_at = ?, error = ? WHERE event_id = ? AND level = ?');
  for (const p of pending) {
    const outcome = await sendTo(cameraWebhook(), 'camera alert', p.text, p.detail);
    record.run(outcome.channel, outcome.status, new Date().toISOString(), outcome.error ?? null, p.eventId, p.level);
  }
}

const isStatus = (s: string): s is MessageStatus => (MESSAGE_STATUSES as readonly string[]).includes(s);

/** Every message sent, per event, for the Triage page. */
export function listCameraAlerts(): AlertsList {
  const messages: Record<string, AlertMessage[]> = {};
  for (const r of cameraDb().prepare('SELECT * FROM alert_messages ORDER BY event_id, level').all() as Row[]) {
    const status = String(r.status);
    if (!isStatus(status)) continue;   // still being sent
    (messages[String(r.event_id)] ??= []).push({ level: Number(r.level), role: String(r.role), status, sentAt: String(r.sent_at) });
  }
  return { channel: cameraAlertChannel(), messages };
}

/** Open live alerts whose latest message went out within the ring window: one in-app alarm each, at its newest step.
    A decision stops the ladder, so a decided alert never rings. */
export function ringingCameraAlerts(now: number = Date.now()): Ringing[] {
  const since = new Date(now - RING_WINDOW_MS).toISOString();
  const latest = cameraDb().prepare('SELECT level, role, sent_at FROM alert_messages WHERE event_id = ? AND sent_at >= ? ORDER BY level DESC LIMIT 1');
  const out: Ringing[] = [];
  for (const { event } of recentLiveEvents(now)) {
    if (!alertable(event)) continue;
    const r = latest.get(event.id, since) as Row | undefined;
    if (!r) continue;
    const level = Number(r.level);
    const camera = getCamera(event.cameraId);
    const place = camera?.area || camera?.name || event.cameraId;
    out.push({
      key: `camera:${event.id}:${level}`,
      kind: 'camera',
      title: level ? `Still not checked at ${place}` : `New camera alert at ${place}`,
      detail: `${eventDef(event.type).label} · ${SEVERITY[severityOf(event.type)].label}${level ? ` · now passed to the ${String(r.role)}` : ''}`,
      href: `${hrefOf('triage')}?event=${encodeURIComponent(event.id)}`,
      tone: 'act',
      at: String(r.sent_at),
    });
  }
  return out;
}

/** For a notifications summary: open live events of the alert window past their response time (`late`), and how
    many of those have been handed up beyond the supervisor (`escalated`). */
export function cameraAlertSummary(now: number = Date.now()): { late: number; escalated: number } {
  let late = 0;
  let escalated = 0;
  for (const { event, video } of recentLiveEvents(now)) {
    if (!alertable(event) || alertSteps(event, video)[1].at > now) continue;
    late++;
    if ([...sentLevels(event.id)].some((l) => l > 0)) escalated++;
  }
  return { late, escalated };
}
