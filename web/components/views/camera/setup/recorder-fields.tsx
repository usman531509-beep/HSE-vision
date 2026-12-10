'use client';

/* Connecting a recorder (DVR/NVR) or IP camera, as numbered steps in plain words: find it, sign in, pick which camera.
   The port sits under "More settings": almost every recorder uses 554. */
import { useId, useState, type ReactNode } from 'react';
import { BRANDS, MAX_CHANNEL, PASSWORD_MASK, RECORDER_BRANDS, type RecorderBrand, type RecorderSource, type StreamQuality } from '@/lib/camera/stream';
import { Select, type SelectOptions } from '../../../select';
import { cx, Icon, meta } from '../../../ui';
import { field, fieldLabel } from '@/components/camera/fields';
import { DiscoverCameras } from './discover-cameras';

const BRAND_OPTIONS: SelectOptions<RecorderBrand> = RECORDER_BRANDS.map((b) => [b, BRANDS[b].label] as const);
const CHANNEL_OPTIONS: SelectOptions<string> = Array.from({ length: MAX_CHANNEL }, (_, i) => [String(i + 1), `Camera ${i + 1}`] as const);
const QUALITY_OPTIONS: SelectOptions<StreamQuality> = [['main', 'Sharp'], ['sub', 'Light']];

export function RecorderFields({ source, onChange, disabled }: {
  source: RecorderSource;
  onChange: (u: Partial<RecorderSource>) => void;
  disabled: boolean;
}) {
  const [more, setMore] = useState(source.port !== 554);
  const moreId = useId();
  return (
    <div className="flex flex-col gap-5">
      <Step n={1} title="Find the recorder">
        <DiscoverCameras selected={source.host} disabled={disabled} onPick={(host, brand) => onChange(brand ? { host, brand } : { host })} />
        <div className="grid grid-cols-2 gap-2.5 max-compact:grid-cols-1">
          <TextInput label="IP address" value={source.host} placeholder="192.168.1.64" mono onChange={(host) => onChange({ host: host.trim() })} />
          <Select label="Make" value={source.brand} options={BRAND_OPTIONS} onChange={(brand) => onChange({ brand })} disabled={disabled} />
        </div>
        <p className={meta}>The IP address is in the recorder’s menu under Network, or on a sticker on the camera. Make: {RECORDER_BRANDS.map((b) => `${BRANDS[b].label} also covers ${BRANDS[b].alsoMakes}`).join('; ')}. For any other make, choose “I have the camera’s address” above.</p>
      </Step>

      <Step n={2} title="Sign in">
        <div className="grid grid-cols-2 gap-2.5 max-compact:grid-cols-1">
          <TextInput label="User name" value={source.user} onChange={(user) => onChange({ user: user.trim() })} />
          <PasswordInput value={source.password} onChange={(password) => onChange({ password })} />
        </div>
        <p className={meta}>The login you use on the recorder’s screen or phone app. A user that can only watch is safest.</p>
      </Step>

      <Step n={3} title="Choose the camera">
        <div className="grid grid-cols-2 gap-2.5 max-compact:grid-cols-1">
          <Select label="Camera on the recorder" value={String(source.channel)} options={CHANNEL_OPTIONS} onChange={(c) => onChange({ channel: Number(c) })} disabled={disabled} />
          <Select label="Picture" value={source.quality} options={QUALITY_OPTIONS} onChange={(quality) => onChange({ quality })} disabled={disabled} />
        </div>
        <p className={meta}>For a single IP camera, keep Camera 1. Sharp (the main stream) is clearer; Light (the substream) uses less of the analysis computer and suits slow networks.</p>
      </Step>

      <div className="flex flex-col gap-2">
        <button type="button" className="inline-flex items-center gap-1 self-start rounded-[6px] text-[12.5px] font-medium text-ink-2 hover:text-ink" aria-expanded={more} aria-controls={moreId} onClick={() => setMore((m) => !m)}>
          <Icon name="chevron" className={cx('size-3.5 transition-transform', !more && '-rotate-90')} />More settings
        </button>
        {more ? (
          <div id={moreId} className="grid grid-cols-2 gap-2.5 max-compact:grid-cols-1">
            <TextInput label="RTSP port" value={source.port ? String(source.port) : ''} inputMode="numeric" onChange={(p) => onChange({ port: Number(p.replace(/\D/g, '')) || 0 })} />
            <p className={cx(meta, 'self-end pb-3')}>Usually 554. Change it only if the recorder’s network settings say otherwise.</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5" aria-label={`Step ${n}: ${title}`}>
      <h4 className="flex items-center gap-2 text-[13px] font-semibold">
        <span className="grid size-5 place-items-center rounded-full bg-ink text-[11px] font-semibold text-paper" aria-hidden="true">{n}</span>
        {title}
      </h4>
      {children}
    </section>
  );
}

export function TextInput({ label, value, onChange, placeholder, inputMode, mono }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; inputMode?: 'numeric'; mono?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <input className={cx(field, mono && 'font-mono')} value={value} inputMode={inputMode} placeholder={placeholder} spellCheck={false} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A saved password is never sent to the browser: the field shows it as saved and stays empty until retyped. */
function PasswordInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [shown, setShown] = useState(false);
  const saved = value === PASSWORD_MASK;
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={fieldLabel}>Password</label>
      <span className="relative flex">
        <input
          id={id} className={cx(field, 'pr-11')} type={shown ? 'text' : 'password'} value={saved ? '' : value}
          placeholder={saved ? 'Saved' : ''} title={saved ? 'Saved. Type to change it.' : undefined} spellCheck={false} autoComplete="new-password" onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button" className="absolute inset-y-1 right-1 grid w-9 place-items-center rounded-[6px] text-ink-2 hover:bg-line"
          aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown((s) => !s)}
        >
          <Icon name={shown ? 'eyeOff' : 'eye'} className="size-4" />
        </button>
      </span>
    </div>
  );
}
