/* What packs add to the vision service's answers: result fields on an analysed video (kept in videos columns of the
   same name) and fields on a stream's live status. Server-only. */
import { PACKS, type PackVideo } from '../camera/packs';
import type { LiveStatus } from '../camera/types';

/** Result fields of the packs in use. They are also videos column names, so each must be a plain identifier. */
export const PACK_RESULT_KEYS: readonly string[] = PACKS.flatMap((p) => p.resultKeys).filter((k) => {
  if (/^[a-z][a-z0-9_]*$/.test(k)) return true;
  console.error(`[camera] ignoring pack result field "${k}": not a plain column name`);
  return false;
});

/** The pack fields of a result body (the vision service's JSON, or a stored row once parsed). */
export function packResults(raw: Record<string, unknown>): PackVideo {
  const out: Record<string, unknown> = {};
  for (const k of PACK_RESULT_KEYS) if (raw[k] !== undefined && raw[k] !== null) out[k] = raw[k];
  return out as PackVideo;
}

/** The packs' part of a live status, from the vision service's status body. */
export function packLiveStatus(raw: Record<string, unknown>): Partial<LiveStatus> {
  return Object.assign({}, ...PACKS.map((p) => p.liveStatus?.(raw) ?? {}));
}
