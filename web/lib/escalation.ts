/* Who is told when an alarm or alert waits for an answer, shared by heat alarms and camera alerts so both ladders
   name the same people, and how a message went out. Pure. */

/** In order: each step up the ladder tells the next person. `short` is for tight lines on a page. */
export const ROLES = [
  { role: 'Area supervisor', short: 'Supervisor' },
  { role: 'Site HSE officer', short: 'HSE officer' },
  { role: 'Plant manager', short: 'Plant manager' },
] as const;

/** `webhook` posts to the team chat; `log` only writes it in the server log, when no chat link is set. */
export const CHANNELS = ['webhook', 'log'] as const;
export type Channel = (typeof CHANNELS)[number];

export const MESSAGE_STATUSES = ['sent', 'failed', 'logged'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];
