import { describe, expect, it } from 'vitest';
import { areas } from './data';
import { crewFor, CYCLE_S, EXIT_X, laneOf, REST_SLOTS, routeToRest, routeToWork, wantedPlace, WORK_SPOTS } from './crew-plan';

const zones = areas.map((a) => a.zone);
/** Same 3 x 2 grid as site.ts: 5 m by 4.4 m areas round the origin. */
const centre = (z: string): [number, number] => { const i = zones.indexOf(z); return [((i % 3) - 1) * 5, (Math.floor(i / 3) - 0.5) * 4.4]; };

describe('wantedPlace', () => {
  it('never rests on continuous work and never works on Stop', () => {
    for (const t of [0, 13, 37, 59]) {
      expect(wantedPlace(60, t, 0.3)).toBe('work');
      expect(wantedPlace(0, t, 0.3)).toBe('rest');
    }
  });

  it('spends the band share of each cycle at work', () => {
    const samples = Array.from({ length: 600 }, (_, k) => wantedPlace(15, (k / 600) * CYCLE_S, 0.2));
    expect(samples.filter((p) => p === 'work').length / samples.length).toBeCloseTo(15 / 60, 2);
  });
});

describe('crew and routes', () => {
  const crew = crewFor(zones, centre, ['Compressor']);

  it('puts one worker on every work spot, each with a rest slot of their own', () => {
    expect(crew.length).toBe(Object.values(WORK_SPOTS).flat().length);
    expect(crew.length).toBeLessThanOrEqual(REST_SLOTS.length);
    expect(new Set(crew.map((c) => c.slot)).size).toBe(crew.length);
  });

  it('marks only the first worker of an area with someone acclimatising as new', () => {
    expect(crew.filter((c) => c.isNew).map((c) => c.area)).toEqual(['Compressor']);
  });

  it('walks out along its row lane, leaves the slab at the exit and comes back to its spot', () => {
    for (const c of crew) {
      const out = routeToRest(c.spot, c.slot);
      expect(out[0]).toEqual([c.spot[0], laneOf(c.spot[1])]);
      expect(out[1]).toEqual([EXIT_X, laneOf(c.spot[1])]);
      expect(out.at(-1)).toEqual(c.slot.path.at(-1));
      const back = routeToWork(c.spot, c.slot);
      expect(back.at(-1)).toEqual(c.spot);
      expect(back).toContainEqual([EXIT_X, laneOf(c.spot[1])]);
    }
  });

  it('keeps the two rows on separate lanes either side of the middle line', () => {
    expect(laneOf(-2)).toBeLessThan(0);
    expect(laneOf(2)).toBeGreaterThan(0);
  });
});
