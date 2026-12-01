/* Triage (FR-D1, D4, C3): each event's severity, response deadline and priority, and the order of the review queue.
   Pure, so the console and any report agree. */
import type { Tone } from '../data';
import type { Camera, CameraEvent, EventType, SiteRisk, Video } from './types';

export type Severity = 'critical' | 'high' | 'medium';

export const SEVERITY: Record<Severity, { label: string; tone: Tone; weight: number; respondMin: number }> = {
  critical: { label: 'Critical', tone: 'act', weight: 3, respondMin: 5 },
  high: { label: 'High', tone: 'watch', weight: 2, respondMin: 15 },
  medium: { label: 'Medium', tone: 'info', weight: 1, respondMin: 60 },
};
export const SEVERITIES = Object.keys(SEVERITY) as Severity[];

/** Severity of each kind of event. A reclassified event takes the severity of its new type. */
export const SEVERITY_OF: Record<EventType, Severity> = {
  fire_smoke: 'critical', smoking: 'critical', spill: 'critical', tanker_moved: 'critical',
  no_extinguisher: 'high', no_attendant: 'high', no_cones: 'high', no_vest: 'high', restricted_zone_entry: 'high',
  tank_area_entry: 'high', generator_entry: 'high',
  possible_missing_ppe: 'medium',
};

/** Only these still need a decision. */
export const isOpen = (e: CameraEvent) => e.review === 'needs_review';
/** Open and live: the response timer runs and lateness counts only for these. Shadow events (FR-C4) still get
    reviewed, but nobody has to answer them in time. */
export const needsResponse = (e: CameraEvent) => isOpen(e) && !e.shadow;

/** When the event happened, in epoch ms: its video's start plus its time in the video. */
export function raisedAt(e: Pick<CameraEvent, 't'>, video: Video | undefined): number {
  const start = video?.startedAt ? Date.parse(video.startedAt) : NaN;
  return (Number.isNaN(start) ? Date.now() : start) + e.t * 1000;
}

export const dueAt = (e: CameraEvent, video: Video | undefined) => raisedAt(e, video) + SEVERITY[SEVERITY_OF[e.type]].respondMin * 60_000;

/** FR-C3 site risk: set per camera; scales the priority of everything that camera raises. */
export const SITE_RISK: Record<SiteRisk, { label: string; factor: number }> = {
  low: { label: 'Low', factor: 0.8 },
  normal: { label: 'Normal', factor: 1 },
  high: { label: 'High', factor: 1.3 },
};
export const SITE_RISKS = Object.keys(SITE_RISK) as SiteRisk[];

/** FR-C3 history: accepted events of the same rule on the same camera in this many days before an event raise it. */
export const PRIORITY_HISTORY_DAYS = 30;
const HISTORY_STEP = 0.1;     // per accepted event
const HISTORY_CAP = 1.5;
const REPEATS_STEP = 0.25;    // per extra repeat within the merge window
const REPEATS_CAP = 2;

/** What priority needs to know beyond the event itself. */
export interface PriorityContext { siteRisk: SiteRisk; acceptedBefore: number }

/** The five factors of an event's priority, for the score and for explaining it. */
export function priorityFactors(e: CameraEvent, ctx: PriorityContext) {
  return {
    severity: SEVERITY[SEVERITY_OF[e.type]].weight,
    confidence: e.confidence,
    repeats: Math.min(REPEATS_CAP, 1 + REPEATS_STEP * (e.repeats - 1)),
    siteRisk: SITE_RISK[ctx.siteRisk].factor,
    // Only accepted ones count: a rejected history means false alarms, which should not push an event up.
    history: Math.min(HISTORY_CAP, 1 + HISTORY_STEP * ctx.acceptedBefore),
  };
}

/** C3: severity × confidence × repeats × site risk × history. Roughly 0 to 12. */
export function priority(e: CameraEvent, ctx: PriorityContext): number {
  const f = priorityFactors(e, ctx);
  return Math.round(f.severity * f.confidence * f.repeats * f.siteRisk * f.history * 100) / 100;
}

/** Builds each event's priority context from all events (not just a filtered view, so filters do not change scores):
    its camera's site risk, and how many earlier events of the same rule on that camera, within PRIORITY_HISTORY_DAYS, were accepted. */
export function priorityContexts(events: CameraEvent[], cameras: Camera[], videoOf: (id: string) => Video | undefined): (e: CameraEvent) => PriorityContext {
  const risk = new Map(cameras.map((c) => [c.id, c.siteRisk]));
  const accepted = new Map<string, number[]>();
  const keyOf = (e: CameraEvent) => `${e.cameraId}|${e.type}`;
  for (const e of events) if (e.review === 'confirmed') accepted.set(keyOf(e), [...(accepted.get(keyOf(e)) ?? []), raisedAt(e, videoOf(e.videoId))]);
  return (e) => {
    const at = raisedAt(e, videoOf(e.videoId));
    const since = at - PRIORITY_HISTORY_DAYS * 86_400_000;
    return {
      siteRisk: risk.get(e.cameraId) ?? 'normal',
      acceptedBefore: (accepted.get(keyOf(e)) ?? []).filter((t) => t < at && t >= since).length,
    };
  };
}

/** Queue order: open live events first, the least time left first, then the highest priority; open shadow events
    next, by priority; decided ones after, newest first. */
export function queueOrder(events: CameraEvent[], videoOf: (id: string) => Video | undefined, priorityOf: (e: CameraEvent) => number): CameraEvent[] {
  const due = new Map(events.map((e) => [e.id, dueAt(e, videoOf(e.videoId))]));
  const score = new Map(events.map((e) => [e.id, priorityOf(e)]));
  const rank = (e: CameraEvent) => (needsResponse(e) ? 0 : isOpen(e) ? 1 : 2);
  return [...events].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) === 0) return (due.get(a.id)! - due.get(b.id)!) || score.get(b.id)! - score.get(a.id)!;
    if (rank(a) === 1) return score.get(b.id)! - score.get(a.id)! || due.get(a.id)! - due.get(b.id)!;
    return (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '') || due.get(b.id)! - due.get(a.id)!;
  });
}

/** "4 min left", "12 min late", for the response timer. */
export function timeLeft(due: number, now: number): { text: string; late: boolean } {
  const min = Math.round((due - now) / 60_000);
  if (min >= 0) return { text: min < 1 ? 'under 1 min left' : min < 120 ? `${min} min left` : `${Math.round(min / 60)} h left`, late: false };
  const over = -min;
  return { text: over < 120 ? `${over} min late` : over < 2880 ? `${Math.round(over / 60)} h late` : `${Math.round(over / 1440)} days late`, late: true };
}
