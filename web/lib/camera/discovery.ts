/* ONVIF camera discovery (FR-A1): the vision service's /discover answer, checked before it reaches a browser.
   The devices are whatever answered on the local network, so every field is checked and trimmed here. */
import type { RecorderBrand } from './stream';
import type { DiscoveredCamera } from './types';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const MAX_DEVICES = 64;

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** The devices in a /discover answer, one per IP address, in IP order. Anything malformed is left out. */
export function parseDiscovery(body: unknown): DiscoveredCamera[] {
  const raw = typeof body === 'object' && body !== null ? (body as { devices?: unknown }).devices : undefined;
  if (!Array.isArray(raw)) return [];
  const byIp = new Map<string, DiscoveredCamera>();
  for (const d of raw.slice(0, MAX_DEVICES)) {
    if (typeof d !== 'object' || d === null) continue;
    const r = d as Record<string, unknown>;
    const ip = typeof r.ip === 'string' && IPV4.test(r.ip) ? r.ip : null;
    if (!ip || byIp.has(ip)) continue;
    const xaddrs = Array.isArray(r.xaddrs) ? r.xaddrs.filter((x): x is string => typeof x === 'string' && /^https?:\/\//.test(x)).map((x) => x.slice(0, 200)) : [];
    byIp.set(ip, { ip, xaddrs, name: text(r.name, 80), hardware: text(r.hardware, 80) });
  }
  const key = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
  return [...byIp.values()].sort((a, b) => key(a.ip) - key(b.ip));
}

/** How a found device is named in the list: its ONVIF name and model, else just its address. */
export function discoveredLabel(d: DiscoveredCamera): string {
  const parts = [d.name, d.hardware && d.hardware !== d.name ? d.hardware : null].filter(Boolean);
  return parts.length ? `${parts.join(' · ')} (${d.ip})` : d.ip;
}

/** Makes recognised from a device's ONVIF name or model (Hikvision models start DS-, Dahua's DH-). */
const MAKES: [RecorderBrand, RegExp][] = [
  ['hikvision', /hikvision|hilook|hiwatch|annke|^i?ds-/i],
  ['dahua', /dahua|cp ?plus|amcrest|lorex|^dh-/i],
];

/** The address scheme a found device most likely uses, so the user need not know its make; null when unknown. */
export function guessBrand(d: DiscoveredCamera): RecorderBrand | null {
  const names = [d.name, d.hardware].filter((v): v is string => !!v);
  return MAKES.find(([, re]) => names.some((n) => re.test(n)))?.[0] ?? null;
}
