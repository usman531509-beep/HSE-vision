/* What needs attention now, read from the camera and heat databases for the Overview. Server-only. */
import { withDecision } from '../camera/decided';
import { needsResponse } from '../camera/triage';
import { ATTENTION_INCIDENTS, type Attention } from '../overview';
import { listEvents, listReviews } from './camera-db';
import { listAlarms } from './heat/alarms';
import { listIncidents } from './incidents';
import { listRuleModes } from './rule-modes-db';

export function attentionNow(): Attention {
  const open = listIncidents().filter((i) => i.status !== 'closed');
  const reviews = listReviews();
  const modes = listRuleModes();
  const triage = listEvents().map((e) => withDecision(e, reviews[e.id], modes)).filter(needsResponse).length;
  return {
    incidents: open.slice(0, ATTENTION_INCIDENTS),
    openIncidents: open.length,
    triage,
    heatAlarms: listAlarms().alarms.filter((a) => !a.clearedAt),
  };
}
