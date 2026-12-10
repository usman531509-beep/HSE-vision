'use client';

/* FR-C4: each use case live or in shadow mode, with how reviewers have judged its events so far, so a rule can be
   switched live once its precision is good enough. */
import { eventDef, EVENT_TYPES } from '@/lib/camera/labels';
import { modeOf, RULE_MODE, RULE_MODES, ruleStats } from '@/lib/camera/rule-modes';
import { useCamera } from '../../../camera/state';
import { FoldCard } from '../../../fold-card';
import { segBtn, segWrap, Table } from '../../../ui';


export function RulesCard() {
  const { modes, events, setRuleMode } = useCamera();
  const stats = ruleStats(events);
  return (
    <FoldCard tour="setup-rules" title="Alert rules for the whole site" sub="Try a new check quietly before it raises real alerts. Applies to every camera.">
      <p className="text-[12.5px] text-muted">{RULE_MODE.live.label}: {RULE_MODE.live.explain} {RULE_MODE.shadow.label}: {RULE_MODE.shadow.explain}</p>
      <Table head={['Use case', 'Accepted', 'Rejected', 'Precision', 'Mode']}>
        {EVENT_TYPES.map((t) => {
          const s = stats[t] ?? { accepted: 0, rejected: 0, open: 0 };
          const judged = s.accepted + s.rejected;
          return (
            <tr key={t}>
              <td>{eventDef(t).label}</td>
              <td className="tabular-nums">{s.accepted}</td>
              <td className="tabular-nums">{s.rejected}</td>
              <td className="tabular-nums">{judged ? `${Math.round((s.accepted / judged) * 100)}%` : '–'}</td>
              <td>
                <div className={segWrap} role="group" aria-label={`Mode for ${eventDef(t).label}`}>
                  {RULE_MODES.map((m) => (
                    <button key={m} type="button" className={segBtn} aria-pressed={modeOf(modes, t) === m} onClick={() => setRuleMode(t, m)}>
                      {RULE_MODE[m].label}
                    </button>
                  ))}
                </div>
              </td>
            </tr>
          );
        })}
      </Table>
    </FoldCard>
  );
}
