/* One data point's details: what it is, how it is read, the catalogue entry for its sensor and the rules that use it.
   Shared by the hall model's sensor card and the sensor map explorer. */
import { existingPoint, newSensor, READ_VIA, rulesFor, STATUS_LABEL, STATUS_NOTE, type PointStatus } from '@/lib/iot/sensor-map';
import { cx, KV, meta } from '../ui';

/** Same look as the chips in the 3D model: existing is ink, new is lime, "sometimes" is dashed. */
export const STATUS_CHIP: Record<PointStatus, string> = {
  existing: 'bg-ink text-paper',
  sometimes: 'bg-paper text-ink border border-dashed border-ink',
  new: 'bg-lime text-lime-ink',
};

export function StatusTag({ status, className }: { status: PointStatus; className?: string }) {
  return <span className={cx('inline-flex h-6 items-center rounded-[6px] px-2 text-[11.5px] font-semibold', STATUS_CHIP[status], className)}>{STATUS_LABEL[status]}</span>;
}

export function CodeChip({ code, status }: { code: string; status: PointStatus }) {
  return <span className={cx('inline-flex h-5 items-center rounded-[4px] px-1.5 font-mono text-[10.5px] font-semibold', STATUS_CHIP[status])}>{code}</span>;
}

export interface PointView {
  where: string; codes: string[]; data: string; status: PointStatus; via: string; use: string; source?: string; unit?: string; tag?: string;
}

export function PointDetail({ p }: { p: PointView }) {
  const rules = rulesFor(p.codes);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {p.codes.map((c) => <CodeChip key={c} code={c} status={p.status} />)}
          <StatusTag status={p.status} />
        </div>
        <b className="mt-2 block text-[15px] font-medium">{p.data}</b>
        <span className={meta}>{p.where}</span>
        <p className="mt-1.5 text-[12.5px] text-ink-2">{STATUS_NOTE[p.status]}</p>
      </div>

      <div>
        {p.tag ? <KV k="Tag" v={<span className="font-mono text-[12px]">{p.tag}</span>} /> : null}
        {p.source ? <KV k="Sensor / source" v={p.source} /> : null}
        {p.unit ? <KV k="Unit" v={p.unit} /> : null}
        <KV k="Read via" v={p.via} />
        <KV k="HSE use" v={p.use} />
      </div>
      <p className={meta}>{READ_VIA[p.via]}. Read-only.</p>

      {p.codes.map((c) => <Catalogue key={c} code={c} />)}

      <div>
        <div className="mb-1 text-[12.5px] font-medium text-muted">Rules that use it</div>
        {rules.length ? (
          <ul className="flex flex-col">
            {rules.map((r) => (
              <li key={r.name} className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-[13px] first:border-t-0">
                <span className="min-w-0">{r.name}</span>
                <span className="flex-none text-[12px] text-muted">{r.event}</span>
              </li>
            ))}
          </ul>
        ) : <p className={meta}>Recorded for reports and trends. No combined rule yet.</p>}
      </div>
    </div>
  );
}

function Catalogue({ code }: { code: string }) {
  const n = newSensor(code);
  if (n) {
    return (
      <div className="rounded-md bg-sunk px-3.5 py-2.5">
        <div className="mb-1 text-[12.5px] font-medium">{code} · {n.name}</div>
        <KV k="Technology" v={n.tech} />
        <KV k="Range" v={`${n.range} ${n.range === '—' ? '' : n.unit}`} />
        <KV k="Alarm levels (start)" v={n.levels} />
        <KV k="Calibrate" v={n.calibrate} />
        <KV k="Certified version" v={n.certified} />
      </div>
    );
  }
  const e = existingPoint(code);
  if (!e) return null;
  return (
    <div className="rounded-md bg-sunk px-3.5 py-2.5">
      <div className="mb-1 text-[12.5px] font-medium">{code} · {e.name}</div>
      <KV k="Usually from" v={e.from} />
      <KV k="Why it matters" v={e.use} />
    </div>
  );
}
