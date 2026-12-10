/* A live clip's cross-camera links (vision-service/areas.py clip_people), checked before they are stored: crop file
   names are matched against one pattern, so the file route can never be pointed outside the clip's folder. */
import type { PersonLink, PersonView } from './types';

/** Crop files the vision service writes into a clip folder. */
export const PERSON_CROP = /^person-\d{1,4}-\d{1,2}\.jpg$/;

const record = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null);
const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** `cropUrl` makes the browser URL for a crop file of this clip. */
export function parsePeople(raw: unknown, cropUrl: (file: string) => string): PersonLink[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const p = record(r);
    if (!p || !Number.isInteger(p.track) || typeof p.person !== 'string' || !Number.isInteger(p.label)) return [];
    const views = (Array.isArray(p.views) ? p.views : []).flatMap((x): PersonView[] => {
      const v = record(x);
      if (!v || typeof v.camera !== 'string' || !isTime(v.at) || typeof v.file !== 'string' || !PERSON_CROP.test(v.file)) return [];
      return [{ cameraId: v.camera, at: v.at, src: cropUrl(v.file) }];
    });
    return [{ track: p.track as number, person: p.person.slice(0, 40), label: p.label as number, views }];
  });
}
