/* Sample data seeded into the database on first run (lib/server/camera-db.ts).
   - Videos: stock footage from Pexels (free licence), re-encoded to 1280×720.
   - Person boxes and tracking IDs: real output of a pretrained person detector (YOLO11m + ByteTrack),
     run once on these clips. Two tracker ID switches were merged by hand.
   - Safety gear: written by hand from the footage. The gear model gets caps and hairnets wrong on these
     clips (it calls them helmets), so hand-checked values show the screens as they should read.
   - Vehicle ramp (CAM 21, added later): Mixkit footage (free licence), with people, cars and gear exactly as the
     vision service's upload pipeline found them (YOLO11s + ByteTrack), unedited. Its Pedestrian lane walkway is where
     people walk down the ramp; two of the cars drive into it. */
import aisle from './tracks/aisle-b.json';
import assembly from './tracks/assembly-2.json';
import stitching from './tracks/stitching-1.json';
import ramp from './tracks/ramp-1.json';
import rampObjects from './tracks/ramp-1-objects.json';
import { CHECK_FPS } from './constants';
// Keep clip paths under the folder isSampleClip (constants.ts) recognises.
import { GEARS } from './labels';
import type { Camera, GearCheck, Gear, ObjectTracks, Tracks, Video, Zone } from './types';

const cameras: Camera[] = [
  { id: 'CAM 09', name: 'Dock 1 aisle', area: 'Dock 1 · storage', requiredGear: ['helmet'], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true },
  { id: 'CAM 18', name: 'Assembly bench', area: 'Line 2 · assembly', requiredGear: ['gloves', 'mask'], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true },
  { id: 'CAM 05', name: 'Stitching line', area: 'Zone 4 · stitching', requiredGear: ['hairnet'], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true },
  { id: 'CAM 16', name: 'Compressor room', area: 'Utilities', requiredGear: ['helmet', 'gloves'], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true },
  { id: 'CAM 21', name: 'Vehicle ramp', area: 'Loading yard', requiredGear: [], confirmFrames: 12, streamUrl: '', siteRisk: 'normal', checkFps: CHECK_FPS.default, liveOn: true },
];

const zones: Zone[] = [
  {
    id: 'z-forklift', cameraId: 'CAM 09', name: 'Forklift lane', kind: 'restricted',
    points: [{ x: 880, y: 330 }, { x: 1280, y: 250 }, { x: 1280, y: 420 }, { x: 1050, y: 720 }, { x: 930, y: 720 }],
  },
  {
    id: 'z-ramp-lane', cameraId: 'CAM 21', name: 'Pedestrian lane', kind: 'walkway',
    points: [{ x: 790, y: 370 }, { x: 900, y: 370 }, { x: 1130, y: 720 }, { x: 850, y: 720 }],
  },
];

const clip = (name: string) => ({ src: `/camera/${name}.mp4`, poster: `/camera/${name}.jpg`, sprite: `/camera/${name}-sprite.jpg` });

/** [person, gear, worn, confidence] read off the footage. */
type Seen = [number, Gear, boolean, number];
const byHand = (rows: Seen[]): GearCheck => ({
  checked: GEARS,
  sightings: rows.map(([trackId, gear, seen, confidence]) => ({ trackId, gear, seen, confidence })),
});

/* In the aisle nobody wears a helmet (caps only); on the bench, person-4 has the mask pulled below the nose
   and person-1 faces away, so the mask cannot be confirmed; at stitching all hairnets are on. */
const videos: Video[] = [
  { id: 'v-aisle', cameraId: 'CAM 09', fileName: 'cam09_2026-11-26_14-06.mp4', ...clip('aisle-b'), recordedAt: '26 Nov, 14:06',
    durationS: 12.2, fps: 25, status: 'completed', tracks: aisle as unknown as Tracks, credit: 'Tiger Lily · Pexels',
    gear: byHand([[1, 'helmet', false, 0.88], [2, 'helmet', false, 0.9], [3, 'helmet', false, 0.86], [1, 'gloves', true, 0.81], [3, 'gloves', true, 0.77]]) },
  { id: 'v-assembly', cameraId: 'CAM 18', fileName: 'cam18_2026-11-26_15-20.mp4', ...clip('assembly-2'), recordedAt: '26 Nov, 15:20',
    durationS: 20, fps: 25, status: 'completed', tracks: assembly as unknown as Tracks, credit: 'Pexels',
    gear: byHand([[1, 'mask', false, 0.54], [2, 'mask', true, 0.92], [2, 'gloves', true, 0.81], [3, 'mask', true, 0.94], [3, 'gloves', true, 0.9], [4, 'mask', false, 0.71]]) },
  { id: 'v-stitching', cameraId: 'CAM 05', fileName: 'cam05_2026-11-26_16-02.mp4', ...clip('stitching-1'), recordedAt: '26 Nov, 16:02',
    durationS: 20, fps: 25, status: 'completed', tracks: stitching as unknown as Tracks, credit: 'Pexels',
    gear: byHand([[1, 'hairnet', true, 0.84], [2, 'hairnet', true, 0.95], [3, 'hairnet', true, 0.9]]) },
  // People are too small here for the gear model to judge anyone, so it reported no sightings.
  { id: 'v-ramp', cameraId: 'CAM 21', fileName: 'cam21_2026-11-26_17-10.mp4', ...clip('ramp-1'), recordedAt: '26 Nov, 17:10',
    durationS: 14.4, fps: 25, status: 'completed', tracks: ramp as unknown as Tracks, objects: rampObjects as unknown as ObjectTracks,
    credit: 'Mixkit', gear: { checked: ['gloves', 'helmet', 'mask', 'vest'], sightings: [] } },
];

export const DEMO = { cameras, zones, videos };

/** Sample cameras added after the first release, with the sample version that added them. A database seeded earlier
    gets each one once (camera-db.ts, PRAGMA user_version), so a sample someone deleted does not come back. */
export const SAMPLE_VERSION = 2;
export const LATER_SAMPLES: { version: number; cameraId: string }[] = [{ version: 2, cameraId: 'CAM 21' }];
