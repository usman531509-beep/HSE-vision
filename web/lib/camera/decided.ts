/* An event as people see it: the stored event with its review decision and its rule's mode applied. Shared by the
   camera pages and every server count (bell, Overview, alert messages), so they always agree. */
import { modeOf, type RuleModes } from './rule-modes';
import type { CameraEvent, DetectedEvent, ReviewRecord } from './types';

export function withDecision(e: DetectedEvent, r: ReviewRecord | undefined, modes: RuleModes): CameraEvent {
  // Shadow mode follows the rule that raised the event, so a reclassification does not change it.
  const shadow = modeOf(modes, e.type) === 'shadow';
  // A reclassified event shows as its new type everywhere; the detected type stays for the record.
  return r?.reclass && r.reclass !== e.type
    ? { ...e, ...r, type: r.reclass, detectedType: e.type, shadow }
    : { ...e, review: r?.review ?? 'needs_review', reason: r?.reason, mergedInto: r?.mergedInto, decidedAt: r?.decidedAt, shadow };
}
