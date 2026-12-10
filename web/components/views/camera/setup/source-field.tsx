'use client';

/* Where the camera's live picture comes from, as a guided flow: choose what it is, fill in a few plain fields, see a
   picture from it, save. Reports the built address and anything still missing to the camera form. */
import { useState } from 'react';
import { buildStreamUrl, DVR_DEFAULTS, OBS, parseStreamSource, sourceProblem, type RecorderSource, type StreamSource } from '@/lib/camera/stream';
import { useCamera } from '../../../camera/state';
import { cx, meta } from '../../../ui';
import { fieldLabel } from '@/components/camera/fields';
import { ObsSteps } from './obs-steps';
import { PictureCheck, runCheck, type Check } from './picture-check';
import { RecorderFields, TextInput } from './recorder-fields';
import { SourceKindPicker, type SourceKind } from './source-kind';

/** A fresh source of a kind, keeping nothing from the previous kind. */
const blank = (kind: SourceKind): StreamSource =>
  kind === 'dvr' ? { kind, host: '', password: '', ...DVR_DEFAULTS }
    : kind === 'obs' ? { kind, key: OBS.defaultKey }
      : kind === 'url' ? { kind, url: '' }
        : { kind };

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
  const recorder = (u: Partial<RecorderSource>): void => { if (source.kind === 'dvr') update({ ...source, ...u }); };

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className={cx(fieldLabel, 'mb-1.5')}>Live picture from</legend>
      <SourceKindPicker value={source.kind} disabled={readOnly} onChange={(k) => k !== source.kind && update(blank(k))} />

      {source.kind === 'dvr' ? <RecorderFields source={source} onChange={recorder} disabled={readOnly} /> : null}
      {source.kind === 'obs' ? <ObsSteps streamKey={source.key} onKey={(key) => update({ kind: 'obs', key })} /> : null}
      {source.kind === 'url' ? (
        <div className="flex flex-col gap-1.5">
          <TextInput label="Camera address" value={source.url} placeholder="rtsp://user:password@192.168.1.70:554/stream1" mono onChange={(url) => update({ kind: 'url', url })} />
          <p className={meta}>It starts with rtsp:// and is in the camera’s manual or app. A saved password shows as dots; leave them to keep it.</p>
        </div>
      ) : null}

      {source.kind === 'none'
        ? <p className={meta}>This camera checks only the videos you upload. Choose another option to watch it live.</p>
        : <PictureCheck check={check} problem={problem} disabled={readOnly} onRun={() => void runCheck(buildStreamUrl(source), cameraId, setCheck)} />}
    </fieldset>
  );
}
