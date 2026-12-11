/* What needs someone right now: camera alerts waiting for a decision, incidents nobody has started, and heat alarms
   nobody has acknowledged. Read fresh on every call, for the top-bar bell and the sidebar counts. Server-only. */
import { withDecision } from '../camera/decided';
import { dueAt, isOpen, needsResponse, raisedAt } from '../camera/triage';
import { fmtWbgt } from '../heat/wbgt';
import { plural, RING_WINDOW_MS, type NotificationItem, type NotificationSummary, type Ringing } from '../notifications';
import { hrefOf } from '../pages';
import { cameraAlertSummary, ringingCameraAlerts } from './camera-alerts';
import { listAll } from './camera-db';
import { countOpenActions } from './follow-up-actions';
import { listAlarms } from './heat/alarms';
import { listIncidents } from './incidents';
import { listRuleModes } from './rule-modes-db';

const iso = (ms: number) => new Date(ms).toISOString();

/** The same numbers as the Triage page: open events to review, and live ones past their response time. */
function cameraAlerts(now: number): { item: NotificationItem | null; open: number; late: number } {
  const { videos, events, reviews } = listAll();
  const modes = listRuleModes();
  const videoOf = new Map(videos.map((v) => [v.id, v]));
  // The decision and mode applied as the camera page applies them: a reclassified event is judged as its new type,
  // while shadow mode follows the rule that raised it.
  const all = events.map((e) => withDecision(e, reviews[e.id], modes));
  const open = all.filter(isOpen);
  const late = all.filter((e) => needsResponse(e) && dueAt(e, videoOf.get(e.videoId)) < now).length;
  if (!open.length) return { item: null, open: 0, late: 0 };
  const oldest = Math.min(...open.map((e) => raisedAt(e, videoOf.get(e.videoId))));
  return {
    open: open.length,
    late,
    item: {
      kind: 'camera',
      title: `${plural(open.length, 'camera alert')} waiting${late ? ` · ${late} late` : ''}`,
      detail: escalatedDetail(now) ?? (late ? 'Past the time to answer. Look at them first.' : 'Look at each clip and decide.'),
      href: hrefOf('triage'),
      tone: late ? 'act' : 'watch',
      at: iso(oldest),
    },
  };
}

/** Says so once a manager has been messaged, because that is when it stops being routine. */
function escalatedDetail(now: number): string | null {
  const { escalated } = cameraAlertSummary(now);
  return escalated ? `Nobody answered in time, so ${plural(escalated, 'alert has', 'alerts have')} gone to a manager.` : null;
}

/** Incidents filed but not started; ones being investigated already have someone on them. */
function newIncidents(): { item: NotificationItem | null; open: number } {
  const open = listIncidents().filter((i) => i.status === 'open');
  if (!open.length) return { item: null, open: 0 };
  const newest = open[0];
  return {
    open: open.length,
    item: {
      kind: 'incident',
      title: `${plural(open.length, 'incident')} not started yet`,
      detail: open.length === 1 ? `${newest.title} at ${newest.area}` : `Newest: ${newest.title} at ${newest.area}`,
      href: hrefOf('incidents'),
      tone: 'act',
      at: open.at(-1)!.occurredAt,
    },
  };
}

/** One item per heat alarm still open that nobody has acknowledged. */
function heatAlarms(): NotificationItem[] {
  return listAlarms().alarms
    .filter((a) => !a.clearedAt && !a.ackedAt)
    .map((a) => ({
      kind: 'heat',
      title: `Heat alarm at ${a.area} · not yet acknowledged`,
      detail: `Up to ${fmtWbgt(a.peak)} °C WBGT at sensor ${a.sensor}.`,
      href: hrefOf('heat'),
      tone: 'act',
      at: a.openedAt,
    }));
}

/** Heat alarms nobody has acknowledged whose latest step was reached within the ring window. */
function ringingHeat(now: number): Ringing[] {
  return listAlarms(now).alarms
    .filter((a) => !a.clearedAt && !a.ackedAt)
    .flatMap((a) => {
      const at = a.notifications.filter((n) => n.level === a.level).at(-1)?.sentAt ?? a.openedAt;
      if (now - Date.parse(at) > RING_WINDOW_MS) return [];
      return [{
        key: `heat:${a.id}:${a.level}`,
        kind: 'heat' as const,
        title: a.level ? `Heat alarm still not acknowledged at ${a.area}` : `Heat alarm at ${a.area}`,
        detail: `Up to ${fmtWbgt(a.peak)} °C WBGT. Move people to shade and water.`,
        href: hrefOf('heat'),
        tone: 'act' as const,
        at,
      }];
    });
}

const URGENCY = { act: 0, watch: 1, info: 2, low: 3, off: 4 } as const;

export function notificationSummary(now: number = Date.now()): NotificationSummary {
  const camera = cameraAlerts(now);
  const incidents = newIncidents();
  const heat = heatAlarms();
  const items = [camera.item, incidents.item, ...heat]
    .filter((i): i is NotificationItem => i !== null)
    .sort((a, b) => URGENCY[a.tone] - URGENCY[b.tone] || a.at.localeCompare(b.at));
  return {
    items,
    ringing: [...ringingCameraAlerts(now), ...ringingHeat(now)].sort((a, b) => b.at.localeCompare(a.at)),
    counts: {
      triage: [camera.open, camera.late ? 'act' : 'watch'],
      incidents: [incidents.open, 'act'],
      heat: [heat.length, 'act'],
    },
    actions: countOpenActions(),
  };
}
