/* Petrol-station pack: the vision service's live SOP snapshot (snake_case, `sop` on a stream's status) in the app's shape. */
import type { LiveRule, LiveSop, SopRule, StationLive } from './types';

interface ServiceSop {
  unloading: boolean;
  detections: { name: string; conf: number }[];
  rules: { type: SopRule; state: 'ok' | 'idle' | 'broken'; since_s?: number; need_s?: number; samples?: number; need_samples?: number; raised?: boolean }[];
}

export const toLiveSop = (s: ServiceSop | null | undefined): LiveSop | null => s ? {
  unloading: s.unloading,
  detections: s.detections,
  rules: s.rules.map((r): LiveRule => r.state === 'broken'
    ? { type: r.type, state: 'broken', sinceS: r.since_s ?? 0, needS: r.need_s ?? 0, samples: r.samples ?? 0, needSamples: r.need_samples ?? 1, raised: !!r.raised }
    : { type: r.type, state: r.state }),
} : null;

export const stationLive = (raw: Record<string, unknown>): StationLive => ({ sop: toLiveSop(raw.sop as ServiceSop | null | undefined) });
