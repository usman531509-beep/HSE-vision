/* Where a live camera's picture comes from, and the RTSP address the vision service is given for it.
   Sources: a recorder (DVR/NVR) or IP camera channel, built from its brand's address scheme; OBS pushed through
   MediaMTX on the analysis machine; or any other rtsp:// address typed by hand. The stored address holds the
   password, so it is masked before it reaches a browser (lib/server keeps the real one). */

export type StreamQuality = 'main' | 'sub';

/** Address schemes of the recorder families most sites have. Other makes use "Other address". */
export const BRANDS = {
  hikvision: { label: 'Hikvision', alsoMakes: 'HiLook, HiWatch and Annke' },
  dahua: { label: 'Dahua', alsoMakes: 'CP Plus, Amcrest and Lorex' },
} as const;
export type RecorderBrand = keyof typeof BRANDS;
export const RECORDER_BRANDS = Object.keys(BRANDS) as RecorderBrand[];

export type StreamSource =
  | { kind: 'none' }
  | { kind: 'dvr'; brand: RecorderBrand; host: string; port: number; user: string; password: string; channel: number; quality: StreamQuality }
  | { kind: 'obs'; key: string }
  | { kind: 'url'; url: string };
export type RecorderSource = Extract<StreamSource, { kind: 'dvr' }>;

/** MediaMTX on the analysis machine: OBS pushes RTMP to it and the vision service reads RTSP back. */
export const OBS = { pushServer: 'rtmp://127.0.0.1:1935', readBase: 'rtsp://127.0.0.1:8554', defaultKey: 'live' } as const;

export const DVR_DEFAULTS = { brand: 'hikvision' as RecorderBrand, port: 554, user: 'admin', channel: 1, quality: 'main' as StreamQuality };
export const MAX_CHANNEL = 64;

/** What a browser sees instead of the password. Sent back unchanged, it means "keep the saved password". */
export const PASSWORD_MASK = '••••••';

const encode = (s: string) => (s === PASSWORD_MASK ? s : encodeURIComponent(s));
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Each brand's channel path, and the pattern that reads one back (channel, then 1 for main or 2 for sub). */
const PATHS: Record<RecorderBrand, { path: (channel: number, quality: StreamQuality) => string; read: RegExp; main: string }> = {
  // Channel 1 main stream is 101, its substream 102.
  hikvision: { path: (c, q) => `/Streaming/Channels/${c}0${q === 'main' ? 1 : 2}`, read: /^\/Streaming\/Channels\/(\d+)0([12])$/, main: '1' },
  // subtype 0 is the main stream, 1 the substream.
  dahua: { path: (c, q) => `/cam/realmonitor?channel=${c}&subtype=${q === 'main' ? 0 : 1}`, read: /^\/cam\/realmonitor\?channel=(\d+)&subtype=([01])$/, main: '0' },
};
const RECORDER_URL = /^rtsp:\/\/([^:@/]+):([^@/]*)@([^:/?]+):(\d+)(\/.*)$/;
const OBS_URL = new RegExp(`^${escapeRe(OBS.readBase)}/([A-Za-z0-9_-]+)$`);
/** user:password@ in any rtsp address. Greedy up to the last @ before the path, as ffmpeg reads it. */
const LOGIN = /^(rtsp:\/\/)([^:@/]*):([^/]*)@([^/]*)(.*)$/;

export function buildStreamUrl(s: StreamSource): string {
  if (s.kind === 'none') return '';
  if (s.kind === 'obs') return `${OBS.readBase}/${s.key}`;
  if (s.kind === 'url') return s.url.trim();
  return `rtsp://${encodeURIComponent(s.user)}:${encode(s.password)}@${s.host}:${s.port}${PATHS[s.brand].path(s.channel, s.quality)}`;
}

/** The source a stored (or masked) address came from. Any other rtsp address reads as a typed one. */
export function parseStreamSource(url: string): StreamSource {
  if (!url) return { kind: 'none' };
  const obs = OBS_URL.exec(url);
  if (obs) return { kind: 'obs', key: obs[1] };
  const m = RECORDER_URL.exec(url);
  if (m) {
    const [, user, password, host, port, rest] = m;
    for (const brand of RECORDER_BRANDS) {
      const p = PATHS[brand].read.exec(rest);
      if (p) return { kind: 'dvr', brand, user: decode(user), password: decode(password), host, port: Number(port), channel: Number(p[1]), quality: p[2] === PATHS[brand].main ? 'main' : 'sub' };
    }
  }
  return { kind: 'url', url };
}

/** The address with its password replaced by PASSWORD_MASK, for anything sent to a browser. */
export function maskStreamUrl(url: string): string {
  const m = LOGIN.exec(url);
  return m && m[3] ? `${m[1]}${m[2]}:${PASSWORD_MASK}@${m[4]}${m[5]}` : url;
}

/** An address from a browser, with a masked password put back from the stored address of the same login on the same
    device (another channel keeps it; another device or user does not). */
export function unmaskStreamUrl(url: string, stored: string): string {
  const m = LOGIN.exec(url);
  if (!m || m[3] !== PASSWORD_MASK) return url;
  const old = LOGIN.exec(stored);
  const password = old && old[2] === m[2] && old[4] === m[4] ? old[3] : '';
  return `${m[1]}${m[2]}:${password}@${m[4]}${m[5]}`;
}

/** The device part of an address (host, or host:port), for messages; empty for OBS. */
export function streamHost(s: StreamSource): string {
  if (s.kind === 'dvr') return s.host;
  if (s.kind !== 'url') return '';
  return /^rtsp:\/\/(?:[^/]*@)?([^/:?]+)/.exec(s.url)?.[1] ?? '';
}

/** Why a source cannot be saved yet, or null when it is complete. */
export function sourceProblem(s: StreamSource): string | null {
  if (s.kind === 'none') return null;
  if (s.kind === 'obs') return /^[A-Za-z0-9_-]{1,40}$/.test(s.key) ? null : 'Use a stream key of letters, digits, - or _.';
  if (s.kind === 'url') {
    if (!/^rtsp:\/\/\S+$/.test(s.url.trim())) return 'Enter an address that starts with rtsp://, as the camera’s manual gives it.';
    return s.url.length > 500 ? 'That address is too long.' : null;
  }
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(s.host)) return 'Enter the recorder’s IP address, for example 192.168.1.64, or find it on the network.';
  if (!Number.isInteger(s.port) || s.port < 1 || s.port > 65535) return 'Enter a port between 1 and 65535 (it is usually 554).';
  if (!s.user) return 'Enter the user name you sign in to the recorder with.';
  if (!s.password) return 'Enter the recorder’s password.';
  if (!Number.isInteger(s.channel) || s.channel < 1 || s.channel > MAX_CHANNEL) return `Pick a camera number from 1 to ${MAX_CHANNEL}.`;
  return null;
}
