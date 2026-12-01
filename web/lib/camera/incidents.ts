/* Words and levels for incidents filed from camera events (FR-D6), declared once. */
import type { Tone } from '../data';
import type { IncidentStatus } from './types';

export const INCIDENT_STATUS: Record<IncidentStatus, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'act' },
  investigating: { label: 'Investigating', tone: 'watch' },
  closed: { label: 'Closed', tone: 'low' },
};
export const INCIDENT_STATUSES = Object.keys(INCIDENT_STATUS) as IncidentStatus[];

/** How an incident number is shown: INC-0007. */
export const incidentNo = (id: number) => `INC-${String(id).padStart(4, '0')}`;
