/* Under a live picture: the objects the detector tracks now (cars, motorcycles, bottles), what the station SOP models
   found on the last check, and the SOP rules that are being broken, so a person can see why an event was (or was not)
   raised. Kept short; the full rule list opens on request. */
import { EVENT, OBJECT_LABEL, SOP_CLASS_LABEL, SOP_HAZARD_CLASSES, SOP_RULE } from '@/lib/camera/labels';
import type { LiveRule, LiveSop, LiveStatus, TrackedObject } from '@/lib/camera/types';
import type { Tone } from '@/lib/data';
import { Chip, cx, link, meta } from '../../ui';

const heading = 'text-[12px] font-semibold text-muted';
const tag = 'rounded-md px-2 py-0.5 text-[12.5px] tabular-nums';

function ruleChip(rule: LiveRule): { tone: Tone; label: string } {
  if (rule.state !== 'broken') return rule.state === 'ok' ? { tone: 'low', label: 'OK' } : { tone: 'off', label: 'Waiting' };
  const { type, raised, sinceS, needS, samples, needSamples } = rule;
  if (raised) return { tone: EVENT[type].tone, label: 'Event raised' };
  // Time rules count seconds; "N checks in a row" rules (fire, smoking, spill) count checks.
  return { tone: 'watch', label: needS ? `${Math.round(sinceS)} / ${needS} s` : `${samples} / ${needSamples} checks` };
}

/** Detections grouped by class: how many, and the best confidence (the list arrives sorted by confidence). */
function groups(sop: LiveSop): { name: string; count: number; best: number }[] {
  const out = new Map<string, { name: string; count: number; best: number }>();
  for (const d of sop.detections) {
    const g = out.get(d.name) ?? { name: d.name, count: 0, best: d.conf };
    g.count += 1;
    out.set(d.name, g);
  }
  return [...out.values()];
}

function RuleRow({ rule }: { rule: LiveRule }) {
  const chip = ruleChip(rule);
  return (
    <li className="flex items-center justify-between gap-3 py-0.5 text-[13px]">
      <span className="min-w-0 truncate">{SOP_RULE[rule.type]}</span>
      <Chip tone={chip.tone}>{chip.label}</Chip>
    </li>
  );
}

/** Tracked objects in view, as tags; nothing when none are in view. */
function ObjectTags({ objects }: { objects: LiveStatus['objects'] }) {
  const seen = (Object.entries(objects) as [TrackedObject, number][]).filter(([, n]) => n > 0);
  if (!seen.length) return null;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Objects tracked now">
      {seen.map(([name, n]) => <li key={name} className={cx(tag, 'bg-paper')}><b className="font-medium">{OBJECT_LABEL[name] ?? name}{n > 1 ? ` × ${n}` : ''}</b></li>)}
    </ul>
  );
}

export function LivePanel({ sop, objects }: { sop: LiveSop | null; objects: LiveStatus['objects'] }) {
  if (!sop) {
    return (
      <aside className="rounded-[12px] bg-sunk px-3.5 py-3">
        <ObjectTags objects={objects} />
        <p className={cx(meta, 'mt-1.5 first:mt-0')}>No station SOP check yet. The first one takes a few seconds; if this stays, the SOP models are not installed on the analysis server.</p>
      </aside>
    );
  }
  const found = groups(sop);
  const broken = sop.rules.filter((r) => r.state === 'broken');
  const ok = sop.rules.filter((r) => r.state === 'ok').length;
  const waiting = sop.rules.filter((r) => r.state === 'idle').length;
  const summary = [ok && `${ok} OK`, waiting && `${waiting} waiting for a parked tanker`, broken.length && `${broken.length} breaking`].filter(Boolean).join(' · ');

  return (
    <aside aria-label="What the models see on the last check" className="flex flex-col gap-2.5 rounded-[12px] bg-sunk px-3.5 py-3">
      <section aria-live="polite">
        <h4 className={heading}>Detected now</h4>
        <ObjectTags objects={objects} />
        {found.length ? (
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {found.map((g) => (
              <li key={g.name} className={cx(tag, SOP_HAZARD_CLASSES.has(g.name) ? 'bg-act-bg text-act-ink' : 'bg-paper')}>
                <b className="font-medium">{SOP_CLASS_LABEL[g.name] ?? g.name}{g.count > 1 ? ` × ${g.count}` : ''}</b> <span className="text-muted">{g.best.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        ) : <p className={cx(meta, 'mt-1')}>The station SOP models found nothing on the last check.</p>}
      </section>

      <section>
        <h4 className={heading}>Station SOP · {sop.unloading ? 'tanker parked' : 'no parked tanker'}</h4>
        <p className={cx(meta, 'mt-0.5')}>{summary}</p>
        {broken.length ? <ul className="mt-1 flex flex-col">{broken.map((r) => <RuleRow key={r.type} rule={r} />)}</ul> : null}
        <details className="mt-1">
          <summary className={cx(link, 'cursor-pointer text-[12.5px]')}>All {sop.rules.length} rules</summary>
          <ul className="mt-1 flex flex-col">{sop.rules.map((r) => <RuleRow key={r.type} rule={r} />)}</ul>
        </details>
      </section>
    </aside>
  );
}
