'use client';

/* "Find cameras on this network" (FR-A1): the vision service sends an ONVIF probe and lists what answered; picking one
   fills the IP address, and the make when its name gives it away. Only devices that speak ONVIF answer, so an empty
   list does not mean there is no camera. */
import { useState } from 'react';
import { cameraApi } from '@/lib/camera/api';
import { discoveredLabel, guessBrand } from '@/lib/camera/discovery';
import type { RecorderBrand } from '@/lib/camera/stream';
import type { DiscoveredCamera } from '@/lib/camera/types';
import { btn, cx, Icon, meta } from '../../../ui';

type Search = { state: 'idle' } | { state: 'searching' } | { state: 'done'; devices: DiscoveredCamera[] } | { state: 'failed'; text: string };

export function DiscoverCameras({ selected, disabled, onPick }: { selected: string; disabled: boolean; onPick: (ip: string, brand: RecorderBrand | null) => void }) {
  const [search, setSearch] = useState<Search>({ state: 'idle' });

  const find = async (): Promise<void> => {
    setSearch({ state: 'searching' });
    try {
      setSearch({ state: 'done', devices: await cameraApi.discover() });
    } catch (err) {
      setSearch({ state: 'failed', text: (err as Error).message });
    }
  };

  const message = search.state === 'searching' ? 'Searching the network… this takes a few seconds.'
    : search.state === 'failed' ? search.text
      : search.state === 'done' && !search.devices.length
        ? 'Nothing answered. Some recorders have ONVIF switched off: type the IP address below, or turn ONVIF on in the recorder’s network settings.'
        : search.state === 'done' ? 'Pick yours to fill in its address.' : '';

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className={cx(btn('light', 'sm'), 'self-start')} disabled={disabled || search.state === 'searching'} onClick={() => void find()}>
        <Icon name="search" />Find cameras on this network
      </button>
      {message ? <p role="status" className={cx(meta, search.state === 'failed' && 'text-act')}>{message}</p> : null}
      {search.state === 'done' && search.devices.length ? (
        <ul className="flex flex-col gap-1" aria-label="Cameras found">
          {search.devices.map((d) => (
            <li key={d.ip}>
              <button
                type="button" aria-pressed={selected === d.ip} onClick={() => onPick(d.ip, guessBrand(d))}
                className="flex w-full items-center gap-2 rounded-[8px] bg-sunk px-3 py-2 text-left text-[13px] hover:bg-line aria-pressed:bg-sage"
              >
                <Icon name="camera" className="size-3.5 flex-none" />
                <span className="min-w-0 truncate">{discoveredLabel(d)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
