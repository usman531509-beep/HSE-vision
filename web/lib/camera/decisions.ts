/* What a reviewer's decision leads to (FR-D6): which decisions file an HSE incident, and what happens to that incident
   when the decision changes. Pure, so the API and the tests agree. */
import type { IncidentStatus, Review } from './types';

/** Decisions that say "this really happened": they file an incident and are positive training labels (FR-D5). */
export const isAccepted = (review: Review) => review === 'confirmed' || review === 'escalated';

export type IncidentAction = 'create' | 'refresh' | 'remove' | 'keep_undone' | 'none';

/** What to do with an event's incident after its decision is saved.
    - accepted, live rule: file one, or bring the existing one up to date (once per event, however often it is accepted);
    - accepted, shadow rule: nothing new; a shadow rule never files an incident;
    - not accepted (undone, rejected, merged): remove an incident nobody has started on, otherwise keep it and record
      that the decision was undone, because an investigation already under way is a record in its own right. */
export function incidentAction(review: Review, shadow: boolean, incident: { status: IncidentStatus } | null): IncidentAction {
  if (isAccepted(review)) return incident ? 'refresh' : shadow ? 'none' : 'create';
  if (!incident) return 'none';
  return incident.status === 'open' ? 'remove' : 'keep_undone';
}
