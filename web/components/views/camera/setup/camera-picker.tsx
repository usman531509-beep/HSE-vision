'use client';

/* The camera being set up, chosen at the top of the page so areas, details and videos below follow it without
   scrolling to the Cameras table. */
import { useCamera } from '../../../camera/state';
import { Select } from '../../../select';

export function CameraPicker() {
  const { cameras, camId, selectCamera } = useCamera();
  return (
    <div data-tour="setup-camera-picker">
      <Select
        label="Camera" layout="inline" className="min-w-70" value={camId} onChange={selectCamera}
        options={cameras.map((c) => [c.id, `${c.id} · ${c.name}`] as const)}
      />
    </div>
  );
}
