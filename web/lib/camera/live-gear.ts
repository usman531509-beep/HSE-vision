/* The vision service's live gear verdicts (live.py Status.gear), checked before they reach a browser. */
import { GEARS } from './labels';
import type { Gear, LiveGear } from './types';

const gearList = (v: unknown): Gear[] => (Array.isArray(v) ? v.filter((g): g is Gear => GEARS.includes(g as Gear)) : []);

export function parseLiveGear(raw: unknown): LiveGear[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const p = typeof r === 'object' && r !== null ? (r as Record<string, unknown>) : null;
    if (!p || !Number.isInteger(p.person)) return [];
    const name = typeof p.name === 'string' && p.name ? p.name.slice(0, 20) : `person ${p.person as number}`;
    return [{ person: p.person as number, name, worn: gearList(p.worn), missing: gearList(p.missing) }];
  });
}
