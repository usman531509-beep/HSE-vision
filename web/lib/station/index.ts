/* The petrol-station pack: SOP rules, station area kinds and their events, joined to the camera core through
   lib/camera/packs.ts (switch: NEXT_PUBLIC_STATION_PACK=off). Kept apart so it can become its own project. */
import type { CameraPack } from '../camera/pack';
import { STATION_EVENTS, STATION_ZONE_KINDS } from './labels';
import { stationLive } from './live';
import { stationEvents, zoneContext } from './rules';
import type { StationEventType, StationZoneKind } from './types';

export type { StationTypes } from './types';

export const station: CameraPack<StationEventType, StationZoneKind> = {
  id: 'station',
  events: STATION_EVENTS,
  zoneKinds: STATION_ZONE_KINDS,
  resultKeys: ['sop'],
  eventsFromVideo: stationEvents,
  zoneContext,
  nothingFound: (video) => (video.sop?.checked.length ? 'no station SOP rule was broken' : undefined),
  liveStatus: stationLive,
};
