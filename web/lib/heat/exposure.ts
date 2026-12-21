/* Who is exposed, not only how hot it is: work rate, clothing and acclimatisation move the WBGT a person can take.
   The work-rest bands (./wbgt.ts) are written for moderate work, in work clothes, by acclimatised workers. Any other
   case is turned into an equivalent WBGT for that reference person, so one band table serves every job:
   equivalent = WBGT + clothing adjustment + (reference limit - this person's limit). */
import type { Clothing, Workload } from './data';
import { roundWbgt, workRest } from './wbgt';

/** Metabolic rate for a standard 1.8 m² worker, W (ISO 7243:2017 Table A.1, classes 1 to 3). */
export const METABOLIC_W: Record<Workload, number> = { Light: 180, Moderate: 300, Heavy: 415 };

/** ISO 7243:2017 Annex A: reference limit for acclimatised (REL) and unacclimatised (RAL) workers, °C WBGT. */
export const limitWbgt = (watts: number, acclimatised: boolean): number =>
  acclimatised ? 56.7 - 11.5 * Math.log10(watts) : 59.9 - 14.1 * Math.log10(watts);

/** Clothing adjustment, °C WBGT added (ISO 7243:2017 Table B.1, the same values ACGIH uses). */
export const CLOTHING_ADJUST: Record<Clothing, number> = {
  'Work clothes': 0,
  'Double-layer coveralls': 3,
  'Polyolefin coveralls': 1,
  'Vapour-barrier suit': 11,
};

/** The reference the work-rest bands are written for. */
const REFERENCE_LIMIT = limitWbgt(METABOLIC_W.Moderate, true);
/** How much stricter the limit is for someone new to the heat doing routine (moderate) work, °C. */
export const NEW_TO_HEAT_MARGIN = REFERENCE_LIMIT - limitWbgt(METABOLIC_W.Moderate, false);

export interface Wearer { workload: Workload; clothing?: Clothing; acclimatised?: boolean }
export interface LoadPart { label: string; delta: number }
/** Equivalent WBGT for the reference worker, and what moved it, largest first. Parts that add nothing are left out. */
export interface Load { wbgt: number; parts: LoadPart[] }

export function equivalentLoad(wbgt: number, { workload, clothing = 'Work clothes', acclimatised = true }: Wearer): Load {
  const watts = METABOLIC_W[workload];
  // Split the limit change in two so the page can say how much is the work and how much is being new to the heat.
  const work = REFERENCE_LIMIT - limitWbgt(watts, true);
  const acclim = limitWbgt(watts, true) - limitWbgt(watts, acclimatised);
  const parts: LoadPart[] = [
    { label: `${workload} work`, delta: work },
    { label: 'New to the heat', delta: acclim },
    { label: clothing, delta: CLOTHING_ADJUST[clothing] },
  ]
    .map((p) => ({ ...p, delta: roundWbgt(p.delta) }))
    .filter((p) => p.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { wbgt: wbgt + work + acclim + CLOTHING_ADJUST[clothing], parts };
}

/** Minutes of work per hour at a reading for routine (moderate) work: for the crew, and for someone new to the heat. */
export function crewMinutes(wbgt: number): { work: number; workNew: number } {
  return { work: workRest(wbgt).work, workNew: workRest(equivalentLoad(wbgt, { workload: 'Moderate', acclimatised: false }).wbgt).work };
}

export const fmtDelta = (d: number): string => `${d > 0 ? '+' : '-'}${Math.abs(d).toFixed(1)}°`;
