/* Checks request bodies before they reach the database. Each parser returns the clean value or an error message. */
import { CHECK_FPS, CONFIRM_OPTIONS, STREAM, ZONE_LIMITS } from '../camera/constants';
import { FRAME } from '../camera/geometry';
import { GEARS, isEventType, REJECT_REASONS, REVIEWS, ZONE_KINDS } from '../camera/labels';
import { parseStreamSource, sourceProblem } from '../camera/stream';
import { INCIDENT_STATUSES } from '../camera/incidents';
import { RULE_MODES } from '../camera/rule-modes';
import { TRAINING_FILTERS, type TrainingFilter } from '../camera/training';
import { SITE_RISKS } from '../camera/triage';
import type { Camera, EventType, Gear, IncidentStatus, Point, Review, ReviewRecord, RuleMode, SiteRisk, ZoneKind } from '../camera/types';

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): Parsed<never> => ({ ok: false, error });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function parseCamera(id: string, body: unknown): Parsed<Camera> {
  if (!isObject(body)) return fail('Send the camera as a JSON object.');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const area = typeof body.area === 'string' ? body.area.trim() : '';
  if (!name || name.length > 60) return fail('Camera name must be 1 to 60 characters.');
  if (area.length > 60) return fail('Area must be at most 60 characters.');
  const gear = Array.isArray(body.requiredGear) ? body.requiredGear : null;
  if (!gear || !gear.every((g): g is Gear => GEARS.includes(g as Gear))) return fail(`Gear must be a list of: ${GEARS.join(', ')}.`);
  const confirmFrames = Number(body.confirmFrames);
  if (!CONFIRM_OPTIONS.some(([f]) => f === confirmFrames)) return fail('Unsupported confirmation time.');
  const stream = parseStreamUrl(body.streamUrl ?? '');
  if (!stream.ok) return stream;
  const siteRisk = (body.siteRisk ?? 'normal') as SiteRisk;
  if (!SITE_RISKS.includes(siteRisk)) return fail(`Site risk must be one of: ${SITE_RISKS.join(', ')}.`);
  const checkFps = parseCheckFps(body.checkFps);
  if (!checkFps.ok) return checkFps;
  return { ok: true, value: { id, name, area, requiredGear: [...new Set(gear)], confirmFrames, streamUrl: stream.value, checkFps: checkFps.value, siteRisk } };
}

/** Frames a second checked on the live stream (FR-A2): a whole number in the CHECK_FPS range; left out, the default. */
export function parseCheckFps(raw: unknown): Parsed<number> {
  if (raw === undefined || raw === null) return { ok: true, value: CHECK_FPS.default };
  const fps = typeof raw === 'number' ? raw : NaN;
  return Number.isInteger(fps) && fps >= CHECK_FPS.min && fps <= CHECK_FPS.max
    ? { ok: true, value: fps }
    : fail(`Check rate must be a whole number of frames a second from ${CHECK_FPS.min} to ${CHECK_FPS.max}.`);
}

/** A live stream address, or empty for "not connected". */
export function parseStreamUrl(raw: unknown): Parsed<string> {
  const url = typeof raw === 'string' ? raw.trim() : '';
  if (!url) return { ok: true, value: '' };
  if (url.length > STREAM.maxLength || !STREAM.pattern.test(url)) return fail(STREAM.problem);
  // Only the two supported sources; anything else (a typed address, a webcam) is refused.
  const source = parseStreamSource(url);
  if (source.kind === 'none') return fail(STREAM.problem);
  const missing = sourceProblem(source);
  return missing ? fail(missing) : { ok: true, value: url };
}

export function parseZoneName(body: unknown): Parsed<string> {
  const name = isObject(body) && typeof body.name === 'string' ? body.name.trim() : '';
  return name && name.length <= ZONE_LIMITS.maxName ? { ok: true, value: name } : fail(`Area name must be 1 to ${ZONE_LIMITS.maxName} characters.`);
}

export function parseZone(body: unknown): Parsed<{ name: string; kind: ZoneKind; points: Point[] }> {
  if (!isObject(body)) return fail('Send the area as a JSON object.');
  const named = parseZoneName(body);
  if (!named.ok) return named;
  const name = named.value;
  // Older clients send no kind; their areas were all restricted areas.
  const kind = (body.kind ?? 'restricted') as ZoneKind;
  if (!ZONE_KINDS.includes(kind)) return fail(`Area kind must be one of: ${ZONE_KINDS.join(', ')}.`);
  const raw = Array.isArray(body.points) ? body.points : [];
  if (raw.length < ZONE_LIMITS.minPoints || raw.length > ZONE_LIMITS.maxPoints) return fail(`An area needs ${ZONE_LIMITS.minPoints} to ${ZONE_LIMITS.maxPoints} corners.`);
  const points: Point[] = [];
  for (const p of raw) {
    const x = isObject(p) ? Number(p.x) : NaN, y = isObject(p) ? Number(p.y) : NaN;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > FRAME.w || y > FRAME.h) return fail('Every corner must be inside the camera picture.');
    points.push({ x: Math.round(x), y: Math.round(y) });
  }
  return { ok: true, value: { name, kind, points } };
}

/** A reviewer's decision (FR-D3). Rejecting needs a reason; merging needs the event it duplicates. */
export function parseReview(body: unknown): Parsed<ReviewRecord> {
  if (!isObject(body)) return fail('Send the decision as a JSON object.');
  const review = body.review as Review;
  if (!REVIEWS.includes(review)) return fail(`Review must be one of: ${REVIEWS.join(', ')}.`);
  const reason = typeof body.reason === 'string' ? body.reason : undefined;
  if (review === 'false_alarm' && !(REJECT_REASONS as readonly string[]).includes(reason ?? '')) return fail(`Give a reason to reject: ${REJECT_REASONS.join(', ')}.`);
  const reclass = body.reclass == null || body.reclass === '' ? undefined : (body.reclass as EventType);
  if (reclass && !isEventType(reclass)) return fail('Unknown event type to reclassify as.');
  const mergedInto = typeof body.mergedInto === 'string' && body.mergedInto ? body.mergedInto : undefined;
  if (review === 'merged' && !mergedInto) return fail('Choose the event this one duplicates.');
  return { ok: true, value: { review, reason: review === 'false_alarm' ? reason : undefined, reclass, mergedInto: review === 'merged' ? mergedInto : undefined } };
}

/** A use case's mode (FR-C4), for PUT /api/rules/[type]. */
export function parseRuleMode(type: string, body: unknown): Parsed<{ type: EventType; mode: RuleMode }> {
  if (!isEventType(type)) return fail('Unknown use case.');
  const mode = isObject(body) ? body.mode : undefined;
  if (!RULE_MODES.includes(mode as RuleMode)) return fail(`Mode must be one of: ${RULE_MODES.join(', ')}.`);
  return { ok: true, value: { type: type as EventType, mode: mode as RuleMode } };
}

export function parseIncidentStatus(body: unknown): Parsed<IncidentStatus> {
  const status = isObject(body) ? body.status : undefined;
  return INCIDENT_STATUSES.includes(status as IncidentStatus) ? { ok: true, value: status as IncidentStatus }
    : fail(`Status must be one of: ${INCIDENT_STATUSES.join(', ')}.`);
}

/** The training export's filters (FR-D5): decision kind and an inclusive range of decision dates (YYYY-MM-DD). */
export function parseTrainingQuery(params: URLSearchParams): Parsed<{ use: TrainingFilter; from?: string; to?: string }> {
  const use = (params.get('decision') || 'all') as TrainingFilter;
  if (!TRAINING_FILTERS.some(([f]) => f === use)) return fail(`Decision must be one of: ${TRAINING_FILTERS.map(([f]) => f).join(', ')}.`);
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const from = params.get('from') || undefined, to = params.get('to') || undefined;
  if ((from && !day.test(from)) || (to && !day.test(to))) return fail('Dates must look like 2026-12-01.');
  return { ok: true, value: { use, from, to } };
}

/** JSON error response used by every camera route. */
export const problem = (status: number, error: string) => Response.json({ error }, { status });

/** Reads a JSON body; a malformed one becomes undefined so the parser reports it. */
export async function readJson(request: Request): Promise<unknown> {
  try { return await request.json(); } catch { return undefined; }
}
