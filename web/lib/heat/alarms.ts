/* Heat alarms: when one opens, who is told, and how it climbs the escalation ladder until someone acknowledges it.
   Shared by the server (which runs the ladder) and the page (which shows it). */
import { z } from 'zod';
import { WORK_REST } from './wbgt';

export const ALARMS_API = '/api/heat/alarms';
export const alarmAckUrl = (id: number): string => `${ALARMS_API}/${id}/ack`;

/** An alarm opens at the first band that needs action (15/45 work-rest)... */
export const ALARM_FROM = WORK_REST.find((b) => b.tone === 'act')?.min ?? 30;
/** ...and clears half a degree under it, so a reading that hovers on the line does not open and close it every tick. */
export const CLEAR_BELOW = ALARM_FROM - 0.5;

const MIN = 60_000;
/** Who hears about an unacknowledged alarm, and when. Level 0 goes out the moment it opens. */
export const ESCALATION = [
  { level: 0, afterMs: 0, role: 'Area supervisor' },
  { level: 1, afterMs: 5 * MIN, role: 'Site HSE officer' },
  { level: 2, afterMs: 15 * MIN, role: 'Plant manager' },
] as const;

/** The highest level an alarm open for `openMs` should have reached. */
export const dueLevel = (openMs: number): number => ESCALATION.filter((e) => openMs >= e.afterMs).at(-1)?.level ?? 0;

export const CHANNELS = ['webhook', 'log'] as const;
export type Channel = (typeof CHANNELS)[number];

export const notification = z.object({
  level: z.number(),
  role: z.string(),
  channel: z.enum(CHANNELS),
  status: z.enum(['sent', 'failed', 'logged']),
  sentAt: z.string(),
  error: z.string().optional(),
});

export const alarm = z.object({
  id: z.number(),
  sensor: z.string(),
  area: z.string(),
  peak: z.number(),
  openedAt: z.string(),
  level: z.number(),
  ackedAt: z.string().optional(),
  ackedBy: z.string().optional(),
  clearedAt: z.string().optional(),
  notifications: z.array(notification),
});
export type Alarm = z.infer<typeof alarm>;

export const alarmList = z.object({ alarms: z.array(alarm), channel: z.enum(CHANNELS) });
export type AlarmList = z.infer<typeof alarmList>;

export const ackInput = z.object({ by: z.string().trim().min(1, 'Say who is acknowledging.').max(60) });
