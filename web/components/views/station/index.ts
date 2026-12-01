/* The petrol-station pack's UI slots (its logic is lib/station), joined to the camera screens in
   components/camera/packs.ts. */
import type { PackUi } from '@/components/camera/pack-slots';
import { station } from '@/lib/station';
import { LiveSopSection } from './live-sop';

export const stationUi: PackUi = { id: station.id, LiveSection: LiveSopSection };
