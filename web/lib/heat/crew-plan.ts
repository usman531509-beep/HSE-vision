/* Where each worker in the 3D site works, where they rest and how they get there and back. Pure: no three.js, so it
   can be tested; the scene (components/views/heat/scene/workers.ts, rest-area.ts) draws it. Metres in scene space,
   except work spots, which are metres from their area's centre. The site slab ends at x = -7.8. */

/** Chairs in one row facing the site (+x), seat 0.45 m high (Poly Haven monobloc, measured). */
export const CHAIR = { x: -9.6, z0: -3.3, step: 0.7, count: 6, seat: 0.45 } as const;
/** Where people stand in the shade when every chair is taken: behind the chairs, reached round the row's end. */
const STAND = { x: -10.6, zs: [-2.6, -1.4, -0.2] } as const;
const ROUND_ROW_Z = 0.9;
/** Where workers leave the slab on their way to rest, one lane per row of areas so they do not walk into each other. */
export const EXIT_X = -7.9;

export interface RestSlot {
  /** Points from the slab exit to the slot, last one is where the worker ends up. */
  path: [number, number][];
  /** Direction the worker faces once there. */
  face: [number, number];
  /** For a chair: the seat they lower themselves onto from the last path point, which is just in front of it. */
  seat?: [number, number];
}

/** Chairs first, then standing places. Each worker owns one slot, so no two ever head for the same chair. */
export const REST_SLOTS: RestSlot[] = [
  ...Array.from({ length: CHAIR.count }, (_, i): RestSlot => {
    const z = CHAIR.z0 + i * CHAIR.step;
    // Stop in front of the chair, then sit back onto it.
    return { path: [[CHAIR.x + 0.62, z]], face: [CHAIR.x + 5, z], seat: [CHAIR.x + 0.06, z] };
  }),
  ...STAND.zs.map((z): RestSlot => ({ path: [[-8.6, ROUND_ROW_Z], [STAND.x, ROUND_ROW_Z], [STAND.x, z]], face: [CHAIR.x + 5, z] })),
];

export type Gesture = 'interact-right' | 'interact-left' | 'pick-up';
export interface WorkSpot { at: [number, number]; face: [number, number]; gesture: Gesture }

/** Spots in open floor in front of each area's equipment (see FURNISH in site.ts), with a clear line to the walkway. */
export const WORK_SPOTS: Record<string, WorkSpot[]> = {
  'Line 2 · Molders': [
    { at: [-0.6, -0.1], face: [-1.3, -0.9], gesture: 'interact-right' },
    { at: [0.9, -0.1], face: [1.6, -0.9], gesture: 'interact-left' },
  ],
  'Zone 4 · Packing': [
    { at: [-0.9, -0.6], face: [-0.9, -1.5], gesture: 'interact-right' },
    { at: [0.85, 0.3], face: [1.3, 0.2], gesture: 'pick-up' },
  ],
  'Press 3': [{ at: [-0.2, 0.3], face: [0, -0.6], gesture: 'interact-right' }],
  Compressor: [{ at: [-1.0, -1.7], face: [-1.0, -0.8], gesture: 'interact-left' }],
  'Tank B': [{ at: [-1.6, -0.9], face: [-0.5, 0.4], gesture: 'interact-right' }],
  'Dock 1': [
    { at: [-0.4, -1.5], face: [-0.5, -0.8], gesture: 'pick-up' },
    { at: [1.7, 0.4], face: [0.9, 1.4], gesture: 'interact-right' },
  ],
};

/** One scene "hour" of the work-rest cycle, seconds: long enough to watch a crew leave and come back. */
export const CYCLE_S = 60;
export const HOUR_MIN = 60;
/** The walkway between the two rows of areas (z = 0); each row walks its own lane. */
const LANE_Z = 0.3;

export type Place = 'work' | 'rest';

/**
 * Where the work-rest band wants a worker now. `work` is minutes of work per hour from the band; `phase` (0 to 1)
 * staggers crews so they do not all leave at once. Continuous work never rests, Stop never works.
 */
export function wantedPlace(work: number, t: number, phase: number): Place {
  if (work <= 0) return 'rest';
  if (work >= HOUR_MIN) return 'work';
  const u = (t / CYCLE_S + phase) % 1;
  return u < work / HOUR_MIN ? 'work' : 'rest';
}

/** The walkway lane for a work spot: back row (z < 0) walks just behind the middle line, front row just in front. */
export const laneOf = (spotZ: number): number => (spotZ < 0 ? -LANE_Z : LANE_Z);

/** Route from a work spot to a rest slot: out to the walkway, along it off the slab, then the slot's own path. */
export function routeToRest(spot: [number, number], slot: RestSlot): [number, number][] {
  const lane = laneOf(spot[1]);
  return [[spot[0], lane], [EXIT_X, lane], ...slot.path];
}

/** The same way back, ending at the work spot. */
export function routeToWork(spot: [number, number], slot: RestSlot): [number, number][] {
  const lane = laneOf(spot[1]);
  return [...slot.path.slice(0, -1).reverse(), [EXIT_X, lane], [spot[0], lane], spot];
}

export interface CrewMember { area: string; spot: [number, number]; face: [number, number]; gesture: Gesture; slot: RestSlot; isNew: boolean; phase: number }

/**
 * Everyone on site: one worker per work spot, each with their own rest slot. The first worker in an area that has
 * someone still acclimatising is that person. `centre` turns an area name into its scene centre.
 */
export function crewFor(zones: string[], centre: (zone: string) => [number, number], newIn: string[]): CrewMember[] {
  const crew: CrewMember[] = [];
  for (const zone of zones) {
    const [cx, cz] = centre(zone);
    (WORK_SPOTS[zone] ?? []).forEach((s, k) => {
      const i = crew.length;
      crew.push({
        area: zone,
        spot: [cx + s.at[0], cz + s.at[1]],
        face: [cx + s.face[0], cz + s.face[1]],
        gesture: s.gesture,
        slot: REST_SLOTS[i % REST_SLOTS.length],
        isNew: k === 0 && newIn.includes(zone),
        // Golden-ratio steps spread the crews evenly round the cycle.
        phase: (i * 0.618) % 1,
      });
    });
  }
  return crew;
}
