'use client';

/* Step 1 of connecting a camera: what the picture comes from, as large choices with a line each, so nobody has to
   know what RTSP or a stream is. Real radio buttons, so arrow keys move between them. */
import type { StreamSource } from '@/lib/camera/stream';
import { cx, Icon, meta, type IconName } from '../../../ui';

export type SourceKind = StreamSource['kind'];

const KINDS: { kind: SourceKind; title: string; desc: string; icon: IconName }[] = [
  { kind: 'dvr', title: 'Recorder or IP camera', desc: 'A DVR, NVR or network camera at this site', icon: 'camera' },
  { kind: 'obs', title: 'Webcam or phone, through OBS', desc: 'OBS on a computer sends the picture', icon: 'monitor' },
  { kind: 'url', title: 'I have the camera’s address', desc: 'Paste an rtsp:// address from its manual', icon: 'link' },
  { kind: 'none', title: 'No live picture', desc: 'Only videos you upload are checked', icon: 'upload' },
];

export function SourceKindPicker({ value, onChange, disabled }: { value: SourceKind; onChange: (k: SourceKind) => void; disabled: boolean }) {
  return (
    <div role="radiogroup" aria-label="Live picture from" className="flex flex-col gap-1.5">
      {KINDS.map(({ kind, title, desc, icon }) => (
        <label
          key={kind}
          className={cx(
            'relative flex cursor-pointer items-start gap-3 rounded-sm bg-sunk px-3.5 py-2.5 hover:bg-line has-checked:bg-sage',
            'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
            disabled && 'pointer-events-none opacity-60',
          )}
        >
          <input type="radio" name="live-source" className="sr-only" checked={value === kind} disabled={disabled} onChange={() => onChange(kind)} />
          <Icon name={icon} className="mt-0.5 size-4.5" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-[13px] font-semibold">{title}</b>
            <span className={meta}>{desc}</span>
          </span>
          {value === kind ? <Icon name="check" className="mt-0.5 size-4" stroke={2.5} /> : null}
        </label>
      ))}
    </div>
  );
}
