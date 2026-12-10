/* Acclimatisation: the body needs about a week of heat work to cope with it, and most heat deaths happen in a
   worker's first days. NIOSH (2016 criteria document, ch. 4) limits the share of a full heat shift on each day
   until the worker is acclimatised, and until then the unacclimatised limit (RAL) applies. */
import { SHIFT_HOURS, type AcclimPlan, type HeatWorker } from './data';

/** Most of a full heat shift allowed on day 1, 2, ... of the plan. New: 20 % a day. Back from a week or more away: 50, 60, 80, 100 %. */
export const ACCLIM_SCHEDULE: Record<AcclimPlan, readonly number[]> = {
  new: [0.2, 0.4, 0.6, 0.8, 1],
  returning: [0.5, 0.6, 0.8, 1],
};
export const PLAN_LABEL: Record<AcclimPlan, string> = { new: 'New worker', returning: 'Back from leave' };

export interface AcclimStatus {
  /** Day of the plan, 1-based. */
  day: number;
  days: number;
  share: number;
  /** Most minutes in heat allowed in a shift. */
  minutes: number;
  acclimatised: boolean;
}

/** Where a worker stands `ahead` days from today (0 = today). */
export function acclimStatus(w: HeatWorker, ahead = 0): AcclimStatus {
  const steps = ACCLIM_SCHEDULE[w.plan];
  const day = w.day + ahead;
  const share = steps[Math.min(day, steps.length) - 1];
  return { day, days: steps.length, share, minutes: Math.round(share * SHIFT_HOURS * 60), acclimatised: share >= 1 };
}

/** Workers still building up on a given day. */
export const stillAcclimatising = (workers: HeatWorker[], ahead = 0): HeatWorker[] =>
  workers.filter((w) => !acclimStatus(w, ahead).acclimatised);

export const fmtMinutes = (m: number): string => (m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);
