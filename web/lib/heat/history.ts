/* The "past incidents" part of an area's heat-risk score: last summer's count (sample baseline in ./data.ts) plus the
   real heat alarms heat.db recorded for the area in the past year. Shared by the server and the heat tab. */
import { z } from 'zod';

export const HISTORY_API = '/api/heat/history';
/** How far back real heat alarms count towards an area's history. */
export const HISTORY_DAYS = 365;

/** Heat alarms per area (zone name) opened in the past HISTORY_DAYS. Areas with none are left out. */
export const alarmHistory = z.record(z.string(), z.number().int().nonnegative());
export type AlarmHistory = z.infer<typeof alarmHistory>;

/** "4 last summer · 2 heat alarms in the past year". Without `alarms` (not loaded yet) only the baseline is named. */
export function historyNote(lastSummer: number, alarms?: number): string {
  const base = `${lastSummer} last summer`;
  if (alarms === undefined) return base;
  return `${base} · ${alarms} heat alarm${alarms === 1 ? '' : 's'} in the past year`;
}
