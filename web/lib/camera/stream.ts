/* Where a live camera's picture comes from, and the RTSP address the vision service is given for it.
   Two sources are supported: a Hikvision DVR/NVR channel, and OBS pushed through MediaMTX on the analysis machine.
   The stored address holds the DVR password, so it is masked before it reaches a browser (lib/server keeps the real one). */

export type StreamQuality = 'main' | 'sub';

export type StreamSource =
  | { kind: 'none' }
  | { kind: 'dvr'; host: string; port: number; user: string; password: string; channel: number; quality: StreamQuality }
  | { kind: 'obs'; key: string };

/** MediaMTX on the analysis machine: OBS pushes RTMP to it and the vision service reads RTSP back. */
export const OBS = { pushServer: 'rtmp://127.0.0.1:1935', readBase: 'rtsp://127.0.0.1:8554', defaultKey: 'live' } as const;

export const DVR_DEFAULTS = { port: 554, user: 'admin', channel: 1, quality: 'main' as StreamQuality };

/** What a browser sees instead of the DVR password. Sent back unchanged, it means "keep the saved password". */
export const PASSWORD_MASK = '••••••';

/** Hikvision channel numbering: channel 1 main stream is 101, its substream 102. */
const streamId = (channel: number, quality: StreamQuality) => `${channel}0${quality === 'main' ? 1 : 2}`;
const DVR_URL = /^rtsp:\/\/([^:@/]+):([^@/]*)@([^:/]+):(\d+)\/Streaming\/Channels\/(\d+)0([12])$/;
const OBS_URL = new RegExp(`^${OBS.readBase.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/([A-Za-z0-9_-]+)$`);

const encode = (s: string) => (s === PASSWORD_MASK ? s : encodeURIComponent(s));
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

export function buildStreamUrl(s: StreamSource): string {
  if (s.kind === 'none') return '';
  if (s.kind === 'obs') return `${OBS.readBase}/${s.key}`;
  return `rtsp://${encodeURIComponent(s.user)}:${encode(s.password)}@${s.host}:${s.port}/Streaming/Channels/${streamId(s.channel, s.quality)}`;
}

/** The source a stored (or masked) address came from. An address in any other shape reads as no source. */
export function parseStreamSource(url: string): StreamSource {
  if (!url) return { kind: 'none' };
  const obs = OBS_URL.exec(url);
  if (obs) return { kind: 'obs', key: obs[1] };
  const dvr = DVR_URL.exec(url);
  if (dvr) {
    const [, user, password, host, port, channel, q] = dvr;
    return { kind: 'dvr', user: decode(user), password: decode(password), host, port: Number(port), channel: Number(channel), quality: q === '1' ? 'main' : 'sub' };
  }
  return { kind: 'none' };
}

/** The address with its password replaced by PASSWORD_MASK, for anything sent to a browser. */
export function maskStreamUrl(url: string): string {
  const s = parseStreamSource(url);
  return s.kind === 'dvr' && s.password ? buildStreamUrl({ ...s, password: PASSWORD_MASK }) : url;
}

/** An address from a browser, with a masked password put back from the stored address of the same DVR login. */
export function unmaskStreamUrl(url: string, stored: string): string {
  const s = parseStreamSource(url);
  if (s.kind !== 'dvr' || s.password !== PASSWORD_MASK) return url;
  const old = parseStreamSource(stored);
  const password = old.kind === 'dvr' && old.host === s.host && old.user === s.user ? old.password : '';
  return buildStreamUrl({ ...s, password });
}

/** Why a source cannot be saved yet, or null when it is complete. */
export function sourceProblem(s: StreamSource): string | null {
  if (s.kind === 'none') return null;
  if (s.kind === 'obs') return /^[A-Za-z0-9_-]{1,40}$/.test(s.key) ? null : 'Use a stream key of letters, digits, - or _.';
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(s.host)) return 'Enter the DVR/NVR IP address, for example 192.168.18.10.';
  if (!Number.isInteger(s.port) || s.port < 1 || s.port > 65535) return 'Enter a port between 1 and 65535 (RTSP is usually 554).';
  if (!s.user) return 'Enter the DVR user name.';
  if (!s.password) return 'Enter the DVR password.';
  if (!Number.isInteger(s.channel) || s.channel < 1 || s.channel > 64) return 'Enter a channel number from 1 to 64.';
  return null;
}
