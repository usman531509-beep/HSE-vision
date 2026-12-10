import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Illustration } from '@/components/illustration';
import { Card, Chip, field, link, meta, Table } from '@/components/ui';
import { ESCALATION } from '@/lib/heat/alarms';
import { dayLabel } from '@/lib/heat/dates';
import { refTitle } from '@/lib/heat/refs';
import { siteClock, siteTime } from '@/lib/heat/site';
import { fmtHour, fmtWbgt, workRest } from '@/lib/heat/wbgt';
import { buildReport, type HeatReport } from '@/lib/server/heat/report';
import { PrintButton } from './print-button';

export const metadata: Metadata = { title: 'Daily heat report' };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DECIDED = { yes: 'Approved', no: 'Kept as planned' } as const;

function Weather({ r }: { r: HeatReport }) {
  if (!r.weather) return <p className={meta}>The weather model has no data for this date (it keeps the last 14 days).</p>;
  const w = r.weather;
  return (
    <Table head={['', 'Peak', 'At', 'Work-rest']}>
      <tr><td>Air temperature</td><td>{fmtWbgt(w.maxTemp)} °C</td><td>-</td><td>-</td></tr>
      <tr><td>WBGT in the sun</td><td>{fmtWbgt(w.sun.wbgt)} °C</td><td>{fmtHour(w.sun.hour)}</td><td>{workRest(w.sun.wbgt).label}</td></tr>
      <tr><td>WBGT in the shade</td><td>{fmtWbgt(w.shade.wbgt)} °C</td><td>{fmtHour(w.shade.hour)}</td><td>{workRest(w.shade.wbgt).label}</td></tr>
    </Table>
  );
}

function Report({ r }: { r: HeatReport }) {
  return (
    <>
      <Card title="Weather" sub={`Open-Meteo model for ${r.place}, WBGT by the Liljegren method`}><Weather r={r} /></Card>
      <Card title="Sensors" sub="Recorded readings for the day">
        {r.sensors.length ? (
          <Table head={['Sensor', 'Highest', 'Mean', 'Readings', 'At or over alarm']}>
            {r.sensors.map((s) => (
              <tr key={s.sensor}><td>{s.sensor}</td><td>{fmtWbgt(s.max)} °C</td><td>{fmtWbgt(s.mean)} °C</td><td>{s.readings}</td><td>{s.overAlarm}</td></tr>
            ))}
          </Table>
        ) : <p className={meta}>No readings were recorded on this day.</p>}
      </Card>
      <Card title="Heat alarms" sub={`${r.alarms.length} opened`}>
        {r.alarms.length ? (
          <Table head={['Opened', 'Area', 'Peak', 'Escalated to', 'Acknowledged', 'Cleared']}>
            {r.alarms.map((a) => (
              <tr key={a.id} className={a.ackedAt ? undefined : 'warn'}>
                <td>{siteTime(a.openedAt)}</td>
                <td>{a.area} <span className="text-muted">· {a.sensor}</span></td>
                <td>{fmtWbgt(a.peak)} °C</td>
                <td>{ESCALATION[a.level]?.role ?? '-'}</td>
                <td>{a.ackedAt ? `${a.ackedBy}, ${siteTime(a.ackedAt)}` : 'Not acknowledged'}</td>
                <td>{a.clearedAt ? siteTime(a.clearedAt) : 'Still open'}</td>
              </tr>
            ))}
          </Table>
        ) : <p className={meta}>No heat alarms on this day.</p>}
      </Card>
      <Card title="Briefing decisions" sub="Suggested schedule changes and what the site head decided">
        {r.decisions.length ? (
          <Table head={['Job', 'Decision', 'At']}>
            {r.decisions.map((d) => (
              <tr key={d.id}><td>{refTitle(d.ref)} <span className="text-muted">· {d.ref}</span></td><td>{DECIDED[d.record.decision]}</td><td>{siteTime(d.record.at)}</td></tr>
            ))}
          </Table>
        ) : <p className={meta}>No decisions were recorded for this day.</p>}
      </Card>
    </>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<'/heat-report'>['searchParams'] }) {
  await connection();
  const asked = (await searchParams).date;
  const date = typeof asked === 'string' && DATE.test(asked) ? asked : siteClock(Date.now()).date;
  let report: HeatReport;
  try {
    report = await buildReport(date);
  } catch (err) {
    console.error('[heat report] failed:', err);
    return <p role="alert" className="text-[13.5px] text-act-ink">The report could not be built: the weather model is unreachable. Try again in a moment.</p>;
  }
  const open = report.alarms.filter((a) => !a.ackedAt).length;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Illustration name="report-header" size="lg" preload />
          <div>
            <h1 className="text-[30px] leading-tight font-normal tracking-[-0.03em]">Daily heat report</h1>
            <p className="mt-1 text-sm text-muted">{report.place} · {dayLabel(report.date)} {report.date.slice(0, 4)} · generated {siteTime(new Date().toISOString())} site time</p>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <form className="flex items-center gap-2">
            <label className="sr-only" htmlFor="date">Date</label>
            <input id="date" name="date" type="date" defaultValue={report.date} className={`${field} h-9 w-auto`} />
            <button type="submit" className="h-9 rounded-[8px] bg-paper px-3.5 text-[12.5px] font-medium ring-1 ring-line hover:bg-sunk">Show</button>
          </form>
          <PrintButton />
        </div>
      </header>
      {open ? <Chip tone="act">{open} alarm{open > 1 ? 's' : ''} never acknowledged</Chip> : null}
      <Report r={report} />
    </>
  );
}

/** Printable record of one day of heat on site, for the HSE file and audits. ?date=YYYY-MM-DD, default today. */
export default function Page({ searchParams }: PageProps<'/heat-report'>) {
  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-5 p-8 print:p-0">
      <a href="/heat" className={`${link} print:hidden`}>Back to Heat risk</a>
      <Suspense fallback={<p className={meta}>Building the report…</p>}>
        <Body searchParams={searchParams} />
      </Suspense>
      <p className={meta}>Visual HSE · HeatShield. WBGT limits follow the ACGIH work-rest table for acclimatised workers doing moderate work.</p>
    </main>
  );
}
