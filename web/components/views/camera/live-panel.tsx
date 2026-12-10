/* Under a live picture: the objects the detector tracks now (cars, motorcycles, bottles), the gear verdicts, then each pack's own section
   (for example the station SOP rules), so a person can see why an event was (or was not) raised. */
import { OBJECT_LABEL } from '@/lib/camera/labels';
import type { Gear, LiveStatus, TrackedObject } from '@/lib/camera/types';
import { panelHeading, panelTag } from '@/components/camera/live-panel-styles';
import { PACK_UI } from '@/components/camera/packs';
import { cx, meta } from '../../ui';
import { LiveGear } from './live-gear';

/** Tracked objects in view, as tags. */
function ObjectTags({ objects }: { objects: LiveStatus['objects'] }) {
  const seen = (Object.entries(objects) as [TrackedObject, number][]).filter(([, n]) => n > 0);
  if (!seen.length) return <p className={cx(meta, 'mt-1')}>No cars, motorcycles or bottles in view.</p>;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Objects tracked now">
      {seen.map(([name, n]) => <li key={name} className={cx(panelTag, 'bg-paper')}><b className="font-medium">{OBJECT_LABEL[name] ?? name}{n > 1 ? ` × ${n}` : ''}</b></li>)}
    </ul>
  );
}

export function LivePanel({ status, requiredGear }: { status: LiveStatus; requiredGear: Gear[] }) {
  return (
    <aside aria-label="What the models see on the last check" className="flex flex-col gap-2.5 rounded-[12px] bg-sunk px-3.5 py-3">
      <section aria-live="polite">
        <h4 className={panelHeading}>Detected now</h4>
        <ObjectTags objects={status.objects} />
      </section>
      <LiveGear status={status} required={requiredGear} />
      {PACK_UI.map(({ id, LiveSection }) => (LiveSection ? <LiveSection key={id} status={status} /> : null))}
    </aside>
  );
}
