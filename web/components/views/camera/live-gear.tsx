/* Under a live picture: what the gear model has decided about each person in view, and which of it raises an event
   on this camera, so a person can see the helmet and vest checks working before any event arrives. */
import { GEAR_LABEL } from '@/lib/camera/labels';
import type { Gear, LiveStatus } from '@/lib/camera/types';
import { panelHeading, panelTag } from '@/components/camera/live-panel-styles';
import { cx, Icon, meta } from '../../ui';

export function LiveGear({ status, required }: { status: LiveStatus; required: Gear[] }) {
  const decided = status.gear.filter((p) => p.worn.length || p.missing.length);
  return (
    <section aria-live="polite">
      <h4 className={panelHeading}>Safety gear</h4>
      {!status.people ? <p className={cx(meta, 'mt-1')}>Nobody in view.</p>
        : !decided.length ? <p className={cx(meta, 'mt-1')}>Looking… the model needs about three seconds of a clear view of someone.</p>
          : (
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {decided.map((p) => (
                <li key={p.person} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12.5px] font-medium">person {p.person}</span>
                  {p.missing.map((g) => (
                    <span key={g} className={cx(panelTag, 'inline-flex items-center gap-1', required.includes(g) ? 'bg-act/15 text-act-ink' : 'bg-paper text-ink-2')}>
                      <Icon name="alert" className="size-3" />No {GEAR_LABEL[g].toLowerCase()}{required.includes(g) ? '' : ' (not required here)'}
                    </span>
                  ))}
                  {p.worn.map((g) => (
                    <span key={g} className={cx(panelTag, 'inline-flex items-center gap-1 bg-paper text-low')}>
                      <Icon name="check" className="size-3" />{GEAR_LABEL[g]}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
      {required.length ? (
        <p className={cx(meta, 'mt-1.5')}>
          Required here: {required.map((g) => GEAR_LABEL[g]).join(', ')}. Missing required gear becomes an event when the current 30-second clip is saved. Gear the model cannot see clearly (often a vest on a close-up) is not decided and raises nothing.
        </p>
      ) : <p className={cx(meta, 'mt-1.5')}>No gear is required on this camera, so nothing here raises an event. Set it in Camera setup.</p>}
    </section>
  );
}
