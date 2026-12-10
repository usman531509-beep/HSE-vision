/* Day labels for the heat module. Formatted by hand, not with Intl, so the server and the browser always print
   the same text (no hydration mismatch) and a viewer's own time zone can never shift a date. */

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** 'Wed 25 Nov' for the day `offset` days after `start` (YYYY-MM-DD). */
export function dayLabel(start: string, offset = 0): string {
  const d = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`Not a date: ${start}`);
  d.setUTCDate(d.getUTCDate() + offset);
  return `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** '18:42' (or '18:42:07') for a fractional hour of the day, as the site clock reads it. */
export function fmtClock(hour: number, seconds = false): string {
  // Round, not floor: an hour built from h + m/60 + s/3600 can land a hair under the whole second.
  const total = Math.round((((hour % 24) + 24) % 24) * 3600) % 86_400;
  const hm = `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}`;
  return seconds ? `${hm}:${pad(total % 60)}` : hm;
}

/** The YYYY-MM-DD date `offset` days after `start`. */
export function addDays(start: string, offset: number): string {
  const d = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`Not a date: ${start}`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
