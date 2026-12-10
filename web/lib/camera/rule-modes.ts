/* FR-C4 shadow mode: each use case runs live (alerts, timers, incidents) or in shadow (recorded and reviewed only),
   so a new rule can prove its precision before anyone is alerted by it. Pure. */
import { isAccepted } from './decisions';
import { eventDef } from './labels';
import type { CameraEvent, EventType, RuleMode } from './types';

export const RULE_MODE: Record<RuleMode, { label: string; explain: string }> = {
  live: { label: 'Live', explain: 'Events get a response timer, count in totals, and accepting one files an incident.' },
  shadow: { label: 'Shadow', explain: 'Events are recorded and reviewed, but have no timer, stay out of totals and never file an incident.' },
};
export const RULE_MODES = Object.keys(RULE_MODE) as RuleMode[];

export type RuleModes = Partial<Record<EventType, RuleMode>>;

/** The mode a use case starts in: live, unless its type says its detector still has to prove itself. */
export const defaultModeOf = (type: EventType): RuleMode => eventDef(type).defaultMode ?? 'live';

/** A use case's mode: what someone set, else its default. */
export const modeOf = (modes: RuleModes, type: EventType): RuleMode => modes[type] ?? defaultModeOf(type);

/** The rule that raised an event: what was detected, not what a reviewer reclassified it as. */
export const ruleType = (e: Pick<CameraEvent, 'type' | 'detectedType'>): EventType => e.detectedType ?? e.type;

/** Events that count in totals; shadow events are left out. */
export const liveOnly = (events: CameraEvent[]) => events.filter((e) => !e.shadow);

export interface RuleStats { accepted: number; rejected: number; open: number }

/** Per rule (detected type): how reviewers judged its events, to measure its precision before it goes live. */
export function ruleStats(events: CameraEvent[]): Partial<Record<EventType, RuleStats>> {
  const out: Partial<Record<EventType, RuleStats>> = {};
  for (const e of events) {
    const s = (out[ruleType(e)] ??= { accepted: 0, rejected: 0, open: 0 });
    if (isAccepted(e.review)) s.accepted++;
    else if (e.review === 'false_alarm') s.rejected++;
    else if (e.review === 'needs_review') s.open++;
  }
  return out;
}
