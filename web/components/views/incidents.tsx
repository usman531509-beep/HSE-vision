'use client';

/* Incidents (FR-D6): HSE incidents filed when a reviewer accepts or escalates a live camera event, from the camera
   database. Each links back to its evidence: the boxed key frame, the event clip and the event in Triage. */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { FollowUpAction } from '@/lib/actions';
import { actionsApi } from '@/lib/actions-api';
import { cameraApi } from '@/lib/camera/api';
import { INCIDENT_STATUS, INCIDENT_STATUSES, incidentNo } from '@/lib/camera/incidents';
import { eventDef } from '@/lib/camera/labels';
import { SEVERITY } from '@/lib/camera/triage';
import type { Incident, IncidentStatus } from '@/lib/camera/types';
import { PAGES } from '@/lib/pages';
import { IncidentFollowUps } from './incident-follow-ups';
import { Card, Chip, cx, Filters, Foot, KV, Kpis, link, meta, PageHead, Panel, row, rowBtn, rowMain, rowSide, segBtn, segWrap } from '../ui';

const TRIAGE = PAGES.find((p) => p.id === 'triage')?.href ?? '/';
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
type Filter = 'all' | IncidentStatus;

export function IncidentsView() {
  const [items, setItems] = useState<Incident[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<number | null>(null);
  const [actions, setActions] = useState<FollowUpAction[]>([]);

  const load = useCallback(() => {
    setError(null);
    cameraApi.incidents().then(setItems).catch((err: Error) => setError(err.message));
    actionsApi.list().then(setActions).catch((err: Error) => setError(`Follow-up actions not loaded: ${err.message}`));
  }, []);
  useEffect(load, [load]);

  const setStatus = (id: number, status: IncidentStatus) => {
    cameraApi.setIncidentStatus(id, status)
      .then((saved) => setItems((list) => list?.map((i) => (i.id === saved.id ? saved : i)) ?? list))
      .catch((err: Error) => setError(`Status not saved: ${err.message}`));
  };

  const all = items ?? [];
  const shown = all.filter((i) => filter === 'all' || i.status === filter);
  const selected = shown.find((i) => i.id === picked) ?? shown[0] ?? null;
  const by = (s: IncidentStatus) => all.filter((i) => i.status === s).length;

  return (
    <>
      <PageHead title="Incidents" desc="Filed when a reviewer accepts or escalates a camera event in Triage. Each one keeps its evidence." />
      <Panel>
        <Kpis items={[
          ['Open', by('open'), '', 'Not started yet'],
          ['Investigating', by('investigating'), '', 'Someone is on it'],
          ['Closed', by('closed'), '', 'Done'],
          ['All incidents', all.length, '', 'From camera events'],
        ]} />
        {error ? <p className="text-[13.5px] text-act-ink">{error} <button type="button" className={link} onClick={load}>Try again</button></p> : null}
        {items === null && !error ? <p className={meta}>Loading incidents…</p> : null}
        {items && !all.length ? (
          <Card title="No incidents yet">
            <p className="text-[13.5px]">Accepting or escalating a camera event files an incident here. Events from rules in shadow mode never do.</p>
            <Link className={link} href={TRIAGE}>Go to Triage</Link>
          </Card>
        ) : null}
        {all.length ? (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)] items-start gap-4 max-nav:grid-cols-1">
            <Card tour="list" title="Incidents" sub={`${shown.length} shown`}>
              <Filters label="Filter by status" options={[['all', 'All'], ...INCIDENT_STATUSES.map((s): [Filter, string] => [s, INCIDENT_STATUS[s].label])]} value={filter} onChange={setFilter} />
              {shown.length ? (
                <div className="flex flex-col">
                  {shown.map((i) => (
                    <button key={i.id} type="button" aria-pressed={i.id === selected?.id} onClick={() => setPicked(i.id)} className={cx(row, rowBtn, 'items-start')}>
                      <span className={rowMain}><b>{i.title}</b><span className={cx(meta, 'mt-px block')}>{incidentNo(i.id)} · {when(i.occurredAt)} · {i.cameraId}{i.area ? ` · ${i.area}` : ''}</span></span>
                      <span className={rowSide}><Chip tone={SEVERITY[i.severity].tone}>{SEVERITY[i.severity].label}</Chip><span className={meta}>{INCIDENT_STATUS[i.status].label}</span></span>
                    </button>
                  ))}
                </div>
              ) : <p className={meta}>No incidents with this status.</p>}
            </Card>
            {selected ? <Detail
              key={selected.id} incident={selected} onStatus={(s) => setStatus(selected.id, s)}
              actions={actions.filter((a) => a.incidentId === selected.id)} onAdded={(a) => setActions((list) => [...list, a])}
            /> : null}
          </div>
        ) : null}
        <Foot left="Incidents are kept in the camera database on this server." right="Undoing a decision removes its incident only while it is still open." />
      </Panel>
    </>
  );
}

function Detail({ incident: i, onStatus, actions, onAdded }: {
  incident: Incident; onStatus: (s: IncidentStatus) => void; actions: FollowUpAction[]; onAdded: (a: FollowUpAction) => void;
}) {
  const [frame, setFrame] = useState<'loading' | 'ready' | 'none'>('loading');
  return (
    <Card tour="detail" title={i.title} sub={`${incidentNo(i.id)} · ${i.cameraId}${i.area ? ` · ${i.area}` : ''}`} extra={<Chip tone={SEVERITY[i.severity].tone}>{SEVERITY[i.severity].label}</Chip>}>
      {frame !== 'none' ? (
        <img
          src={cameraApi.evidenceUrl(i.videoId, i.eventId, 'frame')} alt={`Key frame: ${i.description}`}
          className={cx('aspect-video w-full rounded-[10px] bg-cam object-contain', frame === 'loading' && 'opacity-0')}
          onLoad={() => setFrame('ready')} onError={() => setFrame('none')}
        />
      ) : <p className={meta}>The key frame is not available (sample video, or the event changed when its rules were edited).</p>}
      <div className="flex flex-wrap gap-4">
        <Link className={link} href={`${TRIAGE}?event=${encodeURIComponent(i.eventId)}`}>Open the event in Triage</Link>
        {frame === 'ready' ? <a className={link} href={cameraApi.evidenceUrl(i.videoId, i.eventId, 'clip')} target="_blank" rel="noreferrer">Play the event clip</a> : null}
      </div>
      <div>
        <KV k="Happened" v={when(i.occurredAt)} />
        <KV k="Filed" v={when(i.createdAt)} />
        <KV k="Use case" v={eventDef(i.type).label} />
        <KV k="What happened" v={i.description} />
        {i.decisionUndoneAt ? <KV k="Decision undone" v={`${when(i.decisionUndoneAt)}, after work had started, so the incident was kept`} /> : null}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[12.5px] font-medium text-ink-2">Status</span>
        <div className={segWrap} role="group" aria-label="Incident status">
          {INCIDENT_STATUSES.map((s) => (
            <button key={s} type="button" className={segBtn} aria-pressed={i.status === s} onClick={() => onStatus(s)}>{INCIDENT_STATUS[s].label}</button>
          ))}
        </div>
      </div>
      <IncidentFollowUps incident={i} actions={actions} onAdded={onAdded} />
    </Card>
  );
}
