'use client';

import { useEffect, useState } from 'react';
import { CALIBRATION_API, calibrationReport, MIN_HOURS, SETTLED_HOURS, type AreaCalibration, type CalibrationReport } from '@/lib/heat/calibration';
import { wbgtSensors } from '@/lib/heat/data';
import { fmtWbgt } from '@/lib/heat/wbgt';
import { IllustratedNote, Illustration } from '../../illustration';
import { Card, Chip, meta, Table } from '../../ui';
import { getJson } from './api';

/** Readings land once a minute; the hourly comparison only changes slowly. */
const REFRESH_MS = 10 * 60_000;
const signed = (v: number): string => `${v >= 0 ? '+' : ''}${fmtWbgt(v)}°`;
const SENSED = new Set(wbgtSensors.map((s) => s.area));

function Status({ a }: { a: AreaCalibration }) {
  if (!SENSED.has(a.zone)) return <span className="text-muted">No sensor</span>;
  if (a.measured === undefined) return <span className="text-muted">{a.hours} of {MIN_HOURS} h</span>;
  return a.hours < SETTLED_HOURS ? <Chip tone="watch">Provisional · {a.hours} h</Chip> : <Chip tone="low">Settled · {a.hours} h</Chip>;
}

/** Each area's own heat as its sensors measured it, next to the value the engine uses, so a wrong guess shows. */
export function Calibration() {
  const [report, setReport] = useState<CalibrationReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    const load = (): void => {
      getJson(CALIBRATION_API, (v) => calibrationReport.parse(v), ctl.signal)
        .then((r) => { setReport(r); setError(null); })
        .catch((err: unknown) => {
          if (ctl.signal.aborted) return;
          console.error('Heat: calibration failed', err);
          setError(err instanceof Error ? err.message : 'Calibration could not be loaded.');
        });
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, []);

  return (
    <Card
      id="calibration"
      tour="heat-calibration"
      title="Area heat calibration"
      sub={`Sensor readings against the weather model, hour by hour${report ? ` · ${report.source === 'gateway' ? 'real gateway' : 'simulated sensors'}` : ''}`}
    >
      {error ? <p role="alert" className="text-[12.5px] text-act-ink">{error}</p> : null}
      {report && !report.areas.some((a) => a.measured !== undefined) ? (
        <div className="flex items-center gap-4 rounded-md bg-sunk px-4 py-3">
          <Illustration name="calibration" size="md" />
          <p className="text-[13px] text-ink-2">Collecting sensor hours. The first measured values appear after {MIN_HOURS} hours of readings.</p>
        </div>
      ) : null}
      {report ? (
        <Table head={['Area', 'Engine uses', 'Sensors measured', 'Data']}>
          {report.areas.map((a) => (
            <tr key={a.zone}>
              <td>{a.zone}</td>
              <td>{signed(a.current)}</td>
              <td>{a.measured === undefined ? '-' : <>{signed(a.measured)} <span className="text-muted">± {fmtWbgt(a.spread ?? 0)}</span></>}</td>
              <td><Status a={a} /></td>
            </tr>
          ))}
        </Table>
      ) : error ? null : <IllustratedNote name="calibration">Comparing readings with the weather…</IllustratedNote>}
      <p className={meta}>
        Median gap between the area&apos;s sensors and the forecast WBGT it works in (shade indoors, sun outdoors). Shown once {MIN_HOURS} hours are recorded; settled after {SETTLED_HOURS}. A qualified person updates the engine&apos;s value when the two disagree.
      </p>
    </Card>
  );
}
