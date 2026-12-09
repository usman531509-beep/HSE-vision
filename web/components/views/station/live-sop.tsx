/* Station pack, under a live picture: what the station SOP models found on the last check and the SOP rules being
   broken. Kept short; the full rule list opens on request. */
import type { LiveStatus } from '@/lib/camera/types';
import type { Tone } from '@/lib/data';
import { SOP_CLASS_LABEL, SOP_HAZARD_CLASSES, STATION_EVENTS } from '@/lib/station/labels';
import type { LiveRule, LiveSop } from '@/lib/station/types';
import { panelHeading, panelTag } from '@/components/camera/live-panel-styles';
import { Chip, cx, link, meta } from '../../ui';

function ruleChip(rule: LiveRule): { tone: Tone; label: string } {
  if (rule.state !== 'broken') return rule.state === 'ok' ? { tone: 'low', label: 'OK' } : { tone: 'off', label: 'Waiting' };
  const { type, raised, sinceS, needS, samples, needSamples } = rule;
  if (raised) return { tone: STATION_EVENTS[type].tone, label: 'Event raised' };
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
      <span className="min-w-0 truncate">{STATION_EVENTS[rule.type].rule}</span>
      <Chip tone={chip.tone}>{chip.label}</Chip>
    </li>
  );
}

export function LiveSopSection({ status }: { status: LiveStatus }) {
  const { sop } = status;
  if (!sop) {
    return <p className={meta}>No station SOP check yet. The first one takes a few seconds; if this stays, the SOP models are not installed on the analysis server.</p>;
  }
  const found = groups(sop);
  const broken = sop.rules.filter((r) => r.state === 'broken');
  const ok = sop.rules.filter((r) => r.state === 'ok').length;
  const waiting = sop.rules.filter((r) => r.state === 'idle').length;
  const summary = [ok && `${ok} OK`, waiting && `${waiting} waiting for a parked tanker`, broken.length && `${broken.length} breaking`].filter(Boolean).join(' · ');

  return (
    <>
      <section aria-live="polite">
        <h4 className={panelHeading}>Station SOP models</h4>
        {found.length ? (
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {found.map((g) => (
              <li key={g.name} className={cx(panelTag, SOP_HAZARD_CLASSES.has(g.name) ? 'bg-act-bg text-act-ink' : 'bg-paper')}>
                <b className="font-medium">{SOP_CLASS_LABEL[g.name] ?? g.name}{g.count > 1 ? ` × ${g.count}` : ''}</b> <span className="text-muted">{g.best.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        ) : <p className={cx(meta, 'mt-1')}>The station SOP models found nothing on the last check.</p>}
      </section>

      <section>
        <h4 className={panelHeading}>Station SOP · {sop.unloading ? 'tanker parked' : 'no parked tanker'}</h4>
        <p className={cx(meta, 'mt-0.5')}>{summary}</p>
        {broken.length ? <ul className="mt-1 flex flex-col">{broken.map((r) => <RuleRow key={r.type} rule={r} />)}</ul> : null}
        <details className="mt-1">
          <summary className={cx(link, 'cursor-pointer text-[12.5px]')}>All {sop.rules.length} rules</summary>
          <ul className="mt-1 flex flex-col">{sop.rules.map((r) => <RuleRow key={r.type} rule={r} />)}</ul>
        </details>
      </section>
    </>
  );
}
