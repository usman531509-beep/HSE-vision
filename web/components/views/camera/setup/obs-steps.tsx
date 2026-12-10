'use client';

/* Connecting a webcam, phone or screen through OBS: what to type into OBS, with copy buttons so nothing is mistyped.
   OBS cannot serve a stream itself; MediaMTX on the analysis computer takes it in and re-serves it (README). */
import { useState } from 'react';
import { OBS } from '@/lib/camera/stream';
import { cx, Icon, meta } from '../../../ui';
import { TextInput } from './recorder-fields';

export function ObsSteps({ streamKey, onKey }: { streamKey: string; onKey: (key: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <TextInput label="Stream key" value={streamKey} mono onChange={(k) => onKey(k.trim())} />
      <p className={meta}>Use a different key for each camera you connect through OBS.</p>
      <ol className="flex flex-col gap-2 rounded-[10px] bg-sunk px-4 py-3 text-[13px]">
        <li>1. Open OBS, then <b className="font-medium">Settings → Stream</b>.</li>
        <li>2. Service: <b className="font-medium">Custom…</b></li>
        <li className="flex flex-wrap items-center gap-2">3. Server: <Copyable text={OBS.pushServer} /></li>
        <li className="flex flex-wrap items-center gap-2">4. Stream Key: <Copyable text={streamKey || '…'} /></li>
        <li>5. Press <b className="font-medium">OK</b>, then <b className="font-medium">Start Streaming</b>. MediaMTX must be running on the analysis computer.</li>
      </ol>
    </div>
  );
}

function Copyable({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      // Clipboard needs a secure page; the text is on screen to copy by hand.
      console.warn('[camera] copy failed:', err);
    }
  };
  return (
    <span className="inline-flex items-center gap-1 rounded-[6px] bg-paper py-0.5 pl-2 pr-0.5">
      <code className="font-mono text-[12.5px]">{text}</code>
      <button type="button" className={cx('grid size-7 place-items-center rounded-[5px] text-ink-2 hover:bg-line', copied && 'text-low')} aria-label={copied ? 'Copied' : `Copy ${text}`} onClick={() => void copy()}>
        <Icon name={copied ? 'check' : 'copy'} className="size-3.5" />
      </button>
    </span>
  );
}
