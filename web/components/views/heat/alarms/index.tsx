'use client';

import { ESCALATION } from '@/lib/heat/alarms';
import { useNow } from '../../../use-now';
import { IllustratedNote } from '../../../illustration';
import { Card, Chip, meta } from '../../../ui';
import { useAlarms } from '../use-alarms';
import { AlarmRow } from './alarm-row';

/** Minutes move on the rows; a quarter-minute tick is plenty. */
const CLOCK_MS = 15_000;
const LADDER = ESCALATION.map((e) => (e.afterMs ? `${e.role} after ${e.afterMs / 60_000} min` : e.role)).join(', then ');

/** Heat alarms: open ones first with their escalation and acknowledge, then the last day's. */
export function HeatAlarms() {
  const { list, error, ack } = useAlarms();
  const now = useNow(CLOCK_MS);
  const alarms = list?.alarms ?? [];
  const open = alarms.filter((a) => !a.clearedAt);
  const waiting = open.filter((a) => !a.ackedAt).length;
  const channel = list?.channel === 'webhook' ? 'Sent to the alert webhook' : 'Logged on the server only; set HEAT_ALERT_WEBHOOK to send them';

  return (
    <Card
      id="alarms"
      tour="heat-alarms"
      title="Heat alarms"
      sub={`Last 24 hours · ${channel}`}
      extra={<Chip tone={waiting ? 'act' : open.length ? 'watch' : 'low'}>{waiting ? `${waiting} to acknowledge` : open.length ? `${open.length} open` : 'None open'}</Chip>}
    >
      {error ? <p role="alert" className="text-[12.5px] text-act-ink">{error}</p> : null}
      {list && !alarms.length ? <IllustratedNote name="alarms-clear">No heat alarms in the last 24 hours.</IllustratedNote> : null}
      {alarms.length ? (
        <ul className="-my-3 flex flex-col">
          {[...open, ...alarms.filter((a) => a.clearedAt)].map((a) => <AlarmRow key={a.id} a={a} now={now} onAck={ack} />)}
        </ul>
      ) : null}
      <p className={meta}>Unacknowledged alarms go to the {LADDER}. Acknowledging stops the escalation; the alarm clears when the reading falls.</p>
    </Card>
  );
}
