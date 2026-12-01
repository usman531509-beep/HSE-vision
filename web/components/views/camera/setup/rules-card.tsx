'use client';

/* FR-C4: each use case live or in shadow mode, with how reviewers have judged its events so far, so a rule can be
   switched live once its precision is good enough. */
import { EVENT } from '@/lib/camera/labels';
import { modeOf, RULE_MODE, RULE_MODES, ruleStats } from '@/lib/camera/rule-modes';
import type { EventType } from '@/lib/camera/types';
import { useCamera } from '../../../camera/state';
import { Card, segBtn, segWrap, Table } from '../../../ui';

const TYPES = Object.keys(EVENT) as EventType[];

export function RulesCard() {
  const { modes, events, setRuleMode } = useCamera();
  const stats = ruleStats(events);
  return (
    <Card tour="setup-rules" title="Rules" sub={`${RULE_MODE.live.label}: ${RULE_MODE.live.explain} ${RULE_MODE.shadow.label}: ${RULE_MODE.shadow.explain}`}>
      <Table head={['Use case', 'Accepted', 'Rejected', 'Precision', 'Mode']}>
        {TYPES.map((t) => {
          const s = stats[t] ?? { accepted: 0, rejected: 0, open: 0 };
          const judged = s.accepted + s.rejected;
          return (
            <tr key={t}>
              <td>{EVENT[t].label}</td>
              <td className="tabular-nums">{s.accepted}</td>
              <td className="tabular-nums">{s.rejected}</td>
              <td className="tabular-nums">{judged ? `${Math.round((s.accepted / judged) * 100)}%` : '–'}</td>
              <td>
                <div className={segWrap} role="group" aria-label={`Mode for ${EVENT[t].label}`}>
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
    </Card>
  );
}
