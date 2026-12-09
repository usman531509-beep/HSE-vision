'use client';

/* Where the camera's live picture comes from: a DVR/NVR channel (found on the network or typed in) or OBS
   (lib/camera/stream.ts), with a button that tries it before it is saved. Reports the built address and anything still missing to the camera form. */
import { useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import { buildStreamUrl, DVR_DEFAULTS, OBS, parseStreamSource, PASSWORD_MASK, sourceProblem, type StreamSource } from '@/lib/camera/stream';
import { useCamera } from '../../../camera/state';
import { btn, cx, Icon, meta, segBtn, segWrap } from '../../../ui';
import { field, fieldLabel } from '@/components/camera/fields';
import { DiscoverCameras } from './discover-cameras';

type Kind = StreamSource['kind'];
type Check = { state: 'idle' } | { state: 'testing' } | { state: 'ok'; text: string } | { state: 'failed'; text: string };

const KINDS: [Kind, string][] = [['none', 'Not connected'], ['dvr', 'DVR / NVR'], ['obs', 'OBS']];

/** A fresh source of a kind, keeping nothing from the previous kind. */
const blank = (kind: Kind): StreamSource =>
  kind === 'dvr' ? { kind, host: '', password: '', ...DVR_DEFAULTS } : kind === 'obs' ? { kind, key: OBS.defaultKey } : { kind };

export function SourceField({ cameraId, value, onChange }: {
  cameraId: string;
  value: string;
  onChange: (url: string, problem: string | null) => void;
}) {
  const { readOnly } = useCamera();
  const [source, setSource] = useState<StreamSource>(() => parseStreamSource(value));
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const problem = sourceProblem(source);

  const update = (next: StreamSource): void => {
    setSource(next);
    setCheck({ state: 'idle' });
    onChange(buildStreamUrl(next), sourceProblem(next));
  };
  const dvr = (u: Partial<Extract<StreamSource, { kind: 'dvr' }>>): void => { if (source.kind === 'dvr') update({ ...source, ...u }); };

  const test = async (): Promise<void> => {
    setCheck({ state: 'testing' });
    try {
      const { width, height } = await cameraApi.testStream(buildStreamUrl(source), cameraId);
      setCheck({ state: 'ok', text: `Connected. The camera sends ${width}×${height} pictures.` });
    } catch (err) {
      setCheck({ state: 'failed', text: (err as Error).message });
    }
  };

  const message = source.kind === 'none' ? 'Only recorded videos are analysed for this camera.'
    : check.state === 'ok' || check.state === 'failed' ? check.text
      : check.state === 'testing' ? 'Connecting… this can take up to 10 seconds.'
        : problem ?? 'Test the connection, then save. Saving starts live analysis.';
  const bad = check.state === 'failed' || (source.kind !== 'none' && check.state === 'idle' && !!problem);

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className={cx(fieldLabel, 'mb-1.5')}>Live picture from</legend>
      <div className={cx(segWrap, 'self-start')} role="group" aria-label="Live picture from">
        {KINDS.map(([kind, label]) => (
          <button key={kind} type="button" className={segBtn} aria-pressed={source.kind === kind} onClick={() => source.kind !== kind && update(blank(kind))}>{label}</button>
        ))}
      </div>

      {source.kind === 'dvr' ? (
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2.5 max-compact:grid-cols-2">
          <DiscoverCameras selected={source.host} disabled={readOnly} onPick={(host) => dvr({ host })} />
          <Input label="IP address" value={source.host} placeholder="192.168.18.10" mono onChange={(host) => dvr({ host: host.trim() })} />
          <Input label="RTSP port" value={String(source.port)} inputMode="numeric" onChange={(p) => dvr({ port: Number(p) || 0 })} />
          <Input label="Channel" value={String(source.channel)} inputMode="numeric" onChange={(c) => dvr({ channel: Number(c) || 0 })} />
          <Input label="User name" value={source.user} onChange={(user) => dvr({ user: user.trim() })} />
          <Input
            label="Password" type="password" value={source.password === PASSWORD_MASK ? '' : source.password}
            placeholder={source.password === PASSWORD_MASK ? 'Saved; type to change' : ''}
            onChange={(password) => dvr({ password })}
          />
          <div className="flex flex-col gap-1.5">
            <span className={fieldLabel} id="quality-label">Stream</span>
            <div className={cx(segWrap, 'self-start')} role="group" aria-labelledby="quality-label">
              <button type="button" className={segBtn} aria-pressed={source.quality === 'main'} onClick={() => dvr({ quality: 'main' })}>Main</button>
              <button type="button" className={segBtn} aria-pressed={source.quality === 'sub'} onClick={() => dvr({ quality: 'sub' })}>Sub</button>
            </div>
          </div>
          <p className={cx(meta, 'col-span-full')}>Main is clearer (1080p) but heavier for the analysis computer; Sub is lighter and less sharp. Use a DVR user that can only view.</p>
        </div>
      ) : null}

      {source.kind === 'obs' ? (
        <div className="flex flex-col gap-2">
          <Input label="Stream key" value={source.key} mono onChange={(key) => update({ kind: 'obs', key: key.trim() })} />
          <p className={meta}>
            In OBS: Settings → Stream → Service <b className="font-medium">Custom…</b>, Server <code className="font-mono">{OBS.pushServer}</code>, Stream Key <code className="font-mono">{source.key || '…'}</code>, then Start Streaming. MediaMTX must be running on the analysis computer.
          </p>
        </div>
      ) : null}

      {source.kind !== 'none' ? (
        <button type="button" className={cx(btn('light'), 'self-start')} disabled={!!problem || readOnly || check.state === 'testing'} onClick={() => void test()}>
          <Icon name="refresh" />Test connection
        </button>
      ) : null}
      <p role="status" className={cx(meta, 'flex items-start gap-1.5', bad ? 'text-act' : check.state === 'ok' ? 'text-low' : '')}>
        {check.state === 'ok' ? <Icon name="check" className="mt-px size-3.5 flex-none" /> : bad ? <Icon name="alert" className="mt-px size-3.5 flex-none" /> : null}
        <span>{message}</span>
      </p>
    </fieldset>
  );
}

function Input({ label, value, onChange, placeholder, type = 'text', inputMode, mono }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: 'text' | 'password'; inputMode?: 'numeric'; mono?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <input
        className={cx(field, mono && 'font-mono')} value={value} type={type} inputMode={inputMode} placeholder={placeholder}
        spellCheck={false} autoComplete={type === 'password' ? 'new-password' : 'off'} onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
