/* The one place packs' UI slots are joined to the camera screens (their logic is registered in lib/camera/packs.ts).
   To take a pack out, delete its import and its entry below. */
import { PACKS } from '@/lib/camera/packs';
import type { PackUi } from './pack-slots';
import { stationUi } from '../views/station';

const ALL: PackUi[] = [stationUi];

/** UI slots of the packs in use. */
export const PACK_UI: readonly PackUi[] = ALL.filter((ui) => PACKS.some((p) => p.id === ui.id));
