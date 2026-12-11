/* Heat alarms per area over a past window, for the history part of the heat-risk score (lib/heat/history.ts).
   Read-only: alarms are opened and escalated in ./alarms.ts. Server-only. */
import type { AlarmHistory } from '../../heat/history';
import { heatDb, type Row } from './db';

/** How many heat alarms each area opened at or after `sinceIso`. Areas with none are left out. */
export function alarmCountsSince(sinceIso: string): AlarmHistory {
  const rows = heatDb().prepare('SELECT area, COUNT(*) AS n FROM alarms WHERE opened_at >= ? GROUP BY area').all(sinceIso) as Row[];
  return Object.fromEntries(rows.map((r) => [String(r.area), Number(r.n)]));
}
