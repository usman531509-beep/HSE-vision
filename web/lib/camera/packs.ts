/* The one place packs are joined to the camera core. To take a pack out, delete its import and its entries below
   (its UI slots are registered in components/camera/packs.ts). Nothing else in the core imports a pack. */
import type { CameraPack } from './pack';
import { station, type StationTypes } from '../station';

/** The types each registered pack adds, as `{ event, zone, video, live }`; `never` when there are none. */
type Registered = StationTypes;

/** Each pack with its switch: on unless its NEXT_PUBLIC_ flag is `off` (public, so the browser bundle agrees with the server). */
const ALL: [CameraPack, boolean][] = [
  [station, process.env.NEXT_PUBLIC_STATION_PACK !== 'off'],
];

/** The packs in use, in order. */
export const PACKS: readonly CameraPack[] = ALL.filter(([, on]) => on).map(([pack]) => pack);

type Merge<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;
// R is a type parameter so the conditional distributes: one result per pack, and `never` when there are none.
type Field<K extends 'event' | 'zone' | 'video' | 'live', R = Registered> = R extends Record<K, infer T> ? T : never;
export type PackEventType = Field<'event'>;
export type PackZoneKind = Field<'zone'>;
/** Fields packs add to a video and to a camera's live status. */
export type PackVideo = [Registered] extends [never] ? Record<never, never> : Merge<Field<'video'>>;
export type PackLive = [Registered] extends [never] ? Record<never, never> : Merge<Field<'live'>>;
