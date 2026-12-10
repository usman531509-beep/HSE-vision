'use client';

/* Step 1 of connecting a camera: what the picture comes from, as large choices that each say who they are for, so
   nobody has to know what RTSP or a stream is. The chosen one adds a real example and what to have ready.
   Real radio buttons, so arrow keys move between them. */
import type { StreamSource } from '@/lib/camera/stream';
import { cx, Icon, meta, type IconName } from '../../../ui';

export type SourceKind = StreamSource['kind'];

/** Each way to connect, with what the guide says about it: who it is for, a real example, and what to have ready. */
export const KINDS: { kind: SourceKind; title: string; icon: IconName; have: string; example: string; need: string }[] = [
  {
    kind: 'dvr', title: 'Recorder or IP camera', icon: 'camera',
    have: 'A CCTV system: a recorder box wired to cameras, or a camera on the network cable.',
    example: 'A Hikvision or Dahua recorder in the security room, showing 8 cameras on its screen.',
    need: 'The recorder’s IP address and the login you use on its screen or phone app.',
  },
  {
    kind: 'obs', title: 'Webcam or phone, through OBS', icon: 'monitor',
    have: 'No CCTV here, just a laptop webcam or a phone.',
    example: 'Trying it out at your desk, or a demo for a meeting.',
    need: 'OBS (free) on that computer. Your administrator runs MediaMTX, which passes the picture on.',
  },
  {
    kind: 'url', title: 'I have the camera’s address', icon: 'link',
    have: 'An address that starts with rtsp://, from the installer or the camera’s manual.',
    example: 'rtsp://admin:password@192.168.1.70:554/stream1',
    need: 'Only that address.',
  },
  {
    kind: 'none', title: 'No live picture', icon: 'upload',
    have: 'No camera to connect yet, or only recorded clips.',
    example: 'An MP4 exported from your CCTV after an incident.',
    need: 'Nothing now. Upload a video in step 5.',
  },
];

export function SourceKindPicker({ value, onChange, disabled }: { value: SourceKind; onChange: (k: SourceKind) => void; disabled: boolean }) {
  return (
    <div role="radiogroup" aria-label="Live picture from" className="flex flex-col gap-1.5">
      {KINDS.map(({ kind, title, icon, have, example, need }) => {
        const on = value === kind;
        return (
          <label
            key={kind}
            className={cx(
              'relative flex cursor-pointer items-start gap-3 rounded-[10px] bg-sunk px-4 py-3 hover:bg-line has-checked:bg-sage',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
              disabled && 'pointer-events-none opacity-60',
            )}
          >
            <input type="radio" name="live-source" className="sr-only" checked={on} disabled={disabled} onChange={() => onChange(kind)} />
            <Icon name={icon} className="mt-0.5 size-4.5 flex-none" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="text-[13.5px] font-semibold">{title}</b>
              <span className={meta}><span className="font-medium text-ink-2">Pick this if: </span>{have}</span>
              {on ? (
                // The chosen one says what a real case looks like and what to have ready before the fields below.
                <dl className="mt-2 flex flex-col gap-1 rounded-[8px] bg-paper/70 px-3 py-2.5 text-[12.5px]">
                  <div><dt className="inline font-medium">Example: </dt><dd className={cx('inline text-ink-2', kind === 'url' && 'font-mono text-[11.5px] break-all')}>{example}</dd></div>
                  <div><dt className="inline font-medium">Have ready: </dt><dd className="inline text-ink-2">{need}</dd></div>
                </dl>
              ) : null}
            </span>
            {on ? <Icon name="check" className="mt-0.5 size-4 flex-none" stroke={2.5} /> : null}
          </label>
        );
      })}
    </div>
  );
}
