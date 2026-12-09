/* Why "Check the picture" failed, in words for the person setting up the camera. The vision service sends a code
   (vision-service/probe.py); what to try depends on what they were connecting. */
import { BRANDS, OBS, streamHost, type StreamSource } from './stream';

export const STREAM_FAILURES = ['auth', 'forbidden', 'not_found', 'refused', 'unknown_host', 'unreachable', 'not_video', 'failed'] as const;
export type StreamFailure = (typeof STREAM_FAILURES)[number];
export const isStreamFailure = (v: unknown): v is StreamFailure => STREAM_FAILURES.includes(v as StreamFailure);

export function failureText(reason: StreamFailure, s: StreamSource): string {
  if (s.kind === 'obs') {
    if (reason === 'not_found') return 'MediaMTX is running, but OBS is not streaming to it yet. In OBS, press Start Streaming, check the stream key matches, then try again.';
    if (reason === 'refused' || reason === 'unreachable') return `MediaMTX is not running on the analysis computer, so OBS has nowhere to send. Start MediaMTX, point OBS at ${OBS.pushServer}, then try again.`;
    if (reason === 'auth' || reason === 'forbidden') return 'MediaMTX asks for a login to watch this stream. Let the analysis computer read without a password in its settings (mediamtx.yml), then try again.';
    return 'MediaMTX answered, but no picture came from OBS. Check OBS shows the camera in its preview and is streaming, then try again.';
  }
  const host = streamHost(s) || 'that address';
  const recorder = s.kind === 'dvr';
  switch (reason) {
    case 'auth':
      return 'The user name or password is wrong. Use the same login as on the recorder’s screen or phone app.';
    case 'forbidden':
      return 'The login is right, but this user may not watch live video. Give the user live view rights on the recorder, or use another login.';
    case 'not_found':
      return recorder
        ? `${host} answered, but there is no picture at camera ${s.channel}. Check the camera number, or try the other make (${BRANDS[s.brand === 'hikvision' ? 'dahua' : 'hikvision'].label}) if you are unsure of the make.`
        : `${host} answered, but has no picture at that address. Check the path in the address against the camera’s manual.`;
    case 'refused':
      return `${host} is there, but does not accept video on this port. RTSP is usually on port 554; check it is switched on in the recorder’s network settings.`;
    case 'unknown_host':
      return `${host} could not be found. Check the address is typed correctly.`;
    case 'unreachable':
      return `Nothing answered at ${host}. Check the IP address, that the recorder is switched on, and that it is on the same network as the analysis computer.`;
    case 'not_video':
      return `Something answered at ${host}, but it did not send a camera picture. Check the IP address and port.`;
    case 'failed':
      return `Could not get a picture from ${host}. Check the address, the login and that the device is on the same network as the analysis computer.`;
  }
}
