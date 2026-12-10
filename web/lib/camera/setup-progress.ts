/* How far a camera's setup has got, from what is saved, so Camera setup can tick steps off and the camera list can
   say in a word whether a camera is ready. */
import type { Tone } from '../data';
import type { Camera, Video, Zone } from './types';

export interface SetupProgress {
  /** It has a name and a place. */
  placed: boolean;
  /** It has a live picture or at least one video to check. */
  picture: boolean;
  gear: boolean;
  /** Optional steps. */
  areas: boolean;
  videos: boolean;
  /** Required steps done, out of REQUIRED_STEPS. */
  done: number;
}

export const REQUIRED_STEPS = 3;

export function setupProgress(camera: Camera, zones: Zone[], videos: Video[]): SetupProgress {
  const hasVideo = videos.some((v) => v.cameraId === camera.id);
  const placed = !!camera.name.trim() && !!camera.area.trim();
  const picture = !!camera.streamUrl || hasVideo;
  const gear = camera.requiredGear.length > 0;
  return {
    placed, picture, gear,
    areas: zones.some((z) => z.cameraId === camera.id),
    videos: hasVideo,
    done: [placed, picture, gear].filter(Boolean).length,
  };
}

/** One word for the camera list. */
export function cameraState(camera: Camera, videos: Video[]): { label: string; tone: Tone } {
  if (camera.streamUrl) return camera.liveOn ? { label: 'Live', tone: 'low' } : { label: 'Off', tone: 'off' };
  if (videos.some((v) => v.cameraId === camera.id)) return { label: 'Videos only', tone: 'off' };
  return { label: 'No picture yet', tone: 'watch' };
}
