/* Follow-up actions filed from incidents: the contract between the pages and /api/actions, and the words the
   form suggests. Stages are the board's columns (actionCols in ./data). */
import { z } from 'zod';
import { eventDef } from './camera/labels';
import type { Severity } from './camera/triage';
import type { EventType } from './camera/types';
import { actionCols, actionTeams } from './data';

export const ACTIONS_API = '/api/actions';
export const actionUrl = (id: number) => `${ACTIONS_API}/${id}`;

/** How a follow-up action number is shown: FU-0003. */
export const actionNo = (id: number) => `FU-${String(id).padStart(4, '0')}`;

export type ActionTeam = (typeof actionTeams)[number];
export const LAST_STAGE = actionCols.length - 1;

export interface FollowUpAction {
  id: number;
  incidentId: number;
  title: string;
  owner: ActionTeam;
  /** YYYY-MM-DD. */
  due: string;
  /** Index into actionCols: 0 Open … LAST_STAGE Done. */
  stage: number;
  createdAt: string;
  updatedAt: string;
  /** From the incident, so the board can say where the action came from. */
  incidentArea: string;
  incidentSeverity: Severity;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const actionInput = z.object({
  incidentId: z.number().int().positive('Choose the incident this action is for.'),
  title: z.string().trim().min(1, 'Say what needs doing.').max(140, 'Keep it under 140 characters.'),
  owner: z.enum(actionTeams, { error: 'Choose who will do it.' }),
  due: z.string().regex(DAY, 'Choose a date.'),
});
export type ActionInput = z.infer<typeof actionInput>;

export const stageInput = z.object({ stage: z.number().int().min(0).max(LAST_STAGE, 'Unknown step.') });

/** Days from today the form's date starts at. */
export const DEFAULT_DUE_DAYS = 3;

/** A local YYYY-MM-DD, `days` from `from`. */
export function dayFrom(from: Date, days: number): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "14 Dec" for a YYYY-MM-DD. */
export const dueLabel = (due: string) => new Date(`${due}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Past its date and not done yet. */
export const isLate = (a: Pick<FollowUpAction, 'due' | 'stage'>, today: string) => a.stage < LAST_STAGE && a.due < today;

// The usual fix for the core camera rules; other types fall back to their rule or name.
const SUGGEST: Partial<Record<EventType, { what: string; owner: ActionTeam }>> = {
  possible_missing_ppe: { what: 'Remind the team to wear their safety gear', owner: 'Floor team' },
  restricted_zone_entry: { what: 'Check the barrier and warning signs', owner: 'Facilities' },
  vehicle_in_walkway: { what: 'Keep vehicles out of the walkway', owner: 'Facilities' },
};

/** What the form starts with for an incident: "Remind the team to wear their safety gear at Dock 1". */
export function suggestAction(type: EventType, area: string): { title: string; owner: ActionTeam } {
  const at = area ? ` at ${area}` : '';
  const known = SUGGEST[type];
  if (known) return { title: `${known.what}${at}`, owner: known.owner };
  const def = eventDef(type);
  const title = def.rule ? `Remind the team${at}: ${def.rule}` : `Find out why "${def.label}" happened${at} and stop it`;
  return { title, owner: 'HSE officer' };
}
