'use client';

/* An incident's follow-up actions, and the short form that files one. The form starts with a suggestion from the
   incident type, a likely team and a date a few days out, so most people only press Save. */
import Link from 'next/link';
import { useId, useState, type FormEvent } from 'react';
import { DEFAULT_DUE_DAYS, dayFrom, dueLabel, suggestAction, type ActionTeam, type FollowUpAction } from '@/lib/actions';
import { actionsApi } from '@/lib/actions-api';
import type { Incident } from '@/lib/camera/types';
import { actionCols, actionTeams } from '@/lib/data';
import { hrefOf } from '@/lib/pages';
import { Select } from '../select';
import { btn, cx, field, fieldLabel, link, meta, tile } from '../ui';

const TEAM_OPTIONS = actionTeams.map((t) => [t, t] as const);

export function IncidentFollowUps({ incident, actions, onAdded }: {
  incident: Incident; actions: FollowUpAction[]; onAdded: (a: FollowUpAction) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <section aria-label="Follow-up actions" className="flex flex-col gap-2">
      {actions.map((a) => (
        <p key={a.id} className={cx(tile, 'text-[13px]')}>
          <b className="font-medium">Follow-up:</b> {a.title} · {a.owner} · due {dueLabel(a.due)} · {actionCols[a.stage]}
        </p>
      ))}
      {actions.length ? <Link className={link} href={hrefOf('actions')}>See all follow-up actions</Link> : null}
      {adding ? (
        <ActionForm incident={incident} onCancel={() => setAdding(false)} onSaved={(a) => { onAdded(a); setAdding(false); }} />
      ) : (
        <button type="button" className={cx(btn('light', 'sm'), 'self-start')} onClick={() => setAdding(true)}>Add follow-up action</button>
      )}
    </section>
  );
}

function ActionForm({ incident, onCancel, onSaved }: { incident: Incident; onCancel: () => void; onSaved: (a: FollowUpAction) => void }) {
  const id = useId();
  const suggestion = suggestAction(incident.type, incident.area);
  const today = dayFrom(new Date(), 0);
  const [title, setTitle] = useState(suggestion.title);
  const [owner, setOwner] = useState<ActionTeam>(suggestion.owner);
  const [due, setDue] = useState(dayFrom(new Date(), DEFAULT_DUE_DAYS));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onSaved(await actionsApi.add({ incidentId: incident.id, title: title.trim(), owner, due }));
    } catch (err) {
      setError(`Not saved: ${(err as Error).message}`);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
      <h3 id={`${id}-title`} className="text-[13.5px] font-medium">New follow-up action</h3>
      <label className="flex flex-col gap-1.5">
        <span className={fieldLabel}>What needs doing</span>
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={140} autoFocus />
      </label>
      <div className="flex flex-wrap gap-3">
        <Select label="Who" value={owner} options={TEAM_OPTIONS} onChange={setOwner} className="min-w-44" />
        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>By when</span>
          <input type="date" className={cx(field, 'w-auto')} value={due} min={today} onChange={(e) => setDue(e.target.value)} required />
        </label>
      </div>
      {error ? <p role="alert" className="text-[13px] text-act-ink">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" className={btn('dark', 'sm')} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className={btn('light', 'sm')} onClick={onCancel}>Cancel</button>
      </div>
      <p className={meta}>It goes on the Follow-up actions board as Open.</p>
    </form>
  );
}
