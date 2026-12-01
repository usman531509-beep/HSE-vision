'use client';

import { useState, type MouseEvent } from 'react';
import { ZONE_LIMITS } from '@/lib/camera/constants';
import { FRAME } from '@/lib/camera/geometry';
import { ZONE_KIND, ZONE_KINDS } from '@/lib/camera/labels';
import type { Point, Zone, ZoneKind } from '@/lib/camera/types';
import { ENTRY_EVENT } from '@/lib/camera/rules';
import { useCamera } from '../../../camera/state';
import { useConfirm } from '../../../confirm';
import { btn, Card, cx, Icon, meta } from '../../../ui';
import { DraftShape, FrameLayer, ZoneShape } from '../overlay';
import { field, fieldLabel } from '@/components/camera/fields';

const MIN_POINTS = ZONE_LIMITS.minPoints;
/** Swatch colour per area kind, matching the overlay (ZONE_KIND tone). */
const SWATCH: Record<'act' | 'watch', string> = { act: 'bg-act', watch: 'bg-watch' };

/** Draw areas on a still from the camera, each of a kind that decides what the rules do with it (FR-B2).
    Areas are polygons in video pixels. */
export function ZoneEditor() {
  const { camera, videos, zones, events, saveZone } = useCamera();
  const still = videos.find((v) => v.cameraId === camera.id && v.poster)?.poster;
  const camZones = zones.filter((z) => z.cameraId === camera.id);
  const [draft, setDraft] = useState<Point[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ZoneKind>('restricted');
  const defaultName = `${ZONE_KIND[kind].label} ${camZones.filter((z) => z.kind === kind).length + 1}`;

  const addPoint = (e: MouseEvent<SVGSVGElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    setDraft((d) => [...d, { x: Math.round(((e.clientX - r.left) / r.width) * FRAME.w), y: Math.round(((e.clientY - r.top) / r.height) * FRAME.h) }]);
  };
  const [saving, setSaving] = useState(false);
  const save = async (): Promise<void> => {
    setSaving(true);
    const ok = await saveZone(camera.id, name.trim() || defaultName, kind, draft);
    setSaving(false);
    // Keep the drawing when saving fails, so the user can try again.
    if (!ok) return;
    setDraft([]);
    setName('');
  };

  return (
    <Card tour="setup-zones" title="Areas" sub="Click the picture to place corners, then choose the kind, name and save the area">
      <div className="relative aspect-video overflow-hidden rounded-[18px] bg-cam text-cam-ink">
        {still ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a fixed still under an SVG layer; no resizing needed */}
            <img src={still} alt="" className="absolute inset-0 size-full object-contain brightness-[.85]" />
            <FrameLayer label={`${camera.name} still with ${camZones.length} ${camZones.length === 1 ? 'area' : 'areas'}`}>
              {camZones.map((z) => <ZoneShape key={z.id} zone={z} />)}
              <DraftShape points={draft} />
            </FrameLayer>
            {/* Click target on top; the transparent rect makes the whole picture clickable. */}
            <svg viewBox={`0 0 ${FRAME.w} ${FRAME.h}`} className="absolute inset-0 size-full cursor-crosshair" onClick={addPoint} aria-hidden="true">
              <rect width={FRAME.w} height={FRAME.h} fill="transparent" />
            </svg>
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-[13.5px] text-cam-ink/80">
            No picture from this camera yet. Areas are drawn on a still taken from an analysed video.
          </div>
        )}
      </div>

      {still ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[160px] flex-col gap-1.5">
              <span className={fieldLabel}>Kind</span>
              <select className={field} value={kind} onChange={(e) => setKind(e.target.value as ZoneKind)} aria-describedby="zone-kind-hint">
                {ZONE_KINDS.map((k) => <option key={k} value={k}>{ZONE_KIND[k].label}</option>)}
              </select>
            </label>
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <span className={fieldLabel}>Area name</span>
              <input className={field} value={name} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="button" className={btn('light')} disabled={!draft.length} onClick={() => setDraft((d) => d.slice(0, -1))}><Icon name="undo" />Undo corner</button>
            <button type="button" className={btn('light')} disabled={!draft.length} onClick={() => setDraft([])}>Clear</button>
            <button type="button" className={btn('dark')} disabled={draft.length < MIN_POINTS || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save area'}</button>
          </div>
          <p className={meta} id="zone-kind-hint">{ZONE_KIND[kind].hint}</p>
          <p className={meta} role="status">
            {draft.length
              ? `${draft.length} ${draft.length === 1 ? 'corner' : 'corners'} placed${draft.length < MIN_POINTS ? `. Place at least ${MIN_POINTS}.` : '. Ready to save.'}`
              : 'A person counts as inside when their feet are inside the area.'}
          </p>
        </>
      ) : null}

      <ul className="flex flex-col">
        {camZones.map((z) => {
          const hits = events.filter((e) => e.zoneId === z.id);
          return <ZoneRow key={z.id} zone={z} hits={hits.length} reviewed={hits.filter((e) => e.review !== 'needs_review').length} />;
        })}
        {!camZones.length ? <li className={meta}>No areas for this camera yet.</li> : null}
      </ul>
    </Card>
  );
}

/** One saved area: rename in place, or delete after confirming what goes with it. */
function ZoneRow({ zone, hits, reviewed }: { zone: Zone; hits: number; reviewed: number }) {
  const { renameZone, deleteZone } = useCamera();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(zone.name);
  const [busy, setBusy] = useState(false);

  const rename = async (): Promise<void> => {
    const next = name.trim();
    if (!next || next === zone.name) { setEditing(false); setName(zone.name); return; }
    setBusy(true);
    if (await renameZone(zone.id, next)) setEditing(false);
    setBusy(false);
  };
  const remove = async (): Promise<void> => {
    const ok = await confirm({
      danger: true,
      confirmLabel: 'Delete area',
      title: `Delete ${zone.name}?`,
      body: hits
        ? `People will no longer be checked against this area. Its ${hits} ${hits === 1 ? 'entry' : 'entries'}${reviewed ? `, including ${reviewed} already reviewed,` : ''} will be removed from the events.`
        : 'People will no longer be checked against this area.',
    });
    if (!ok) return;
    setBusy(true);
    await deleteZone(zone.id);
    setBusy(false);
  };

  return (
    <li className="flex min-h-[56px] flex-wrap items-center gap-3 border-t border-line px-1 py-2.5 first:border-t-0">
      <span className={cx('size-2.5 flex-none rounded-[2px]', SWATCH[ZONE_KIND[zone.kind].tone])} aria-hidden="true" />
      {editing ? (
        <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); void rename(); }}>
          <input
            className={cx(field, 'h-9')}
            value={name}
            maxLength={ZONE_LIMITS.maxName}
            autoFocus
            aria-label="Area name"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(false); setName(zone.name); } }}
          />
          <button type="submit" className={btn('dark', 'sm')} disabled={busy}>Save</button>
          <button type="button" className={btn('light', 'sm')} onClick={() => { setEditing(false); setName(zone.name); }}>Cancel</button>
        </form>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            <b className="block text-[13.5px] font-medium">{zone.name}</b>
            <span className={meta}>
              {ZONE_KIND[zone.kind].label} · {zone.points.length} corners · {ENTRY_EVENT[zone.kind]
                ? (hits ? `${hits} ${hits === 1 ? 'entry' : 'entries'} found in this camera’s videos` : 'no entries found in this camera’s videos')
                : 'context only, no events of its own'}
            </span>
          </span>
          <button type="button" className={btn('light', 'sm')} onClick={() => setEditing(true)} aria-label={`Rename ${zone.name}`}>Rename</button>
          <button type="button" className={cx(btn('light', 'sm'), 'text-act-ink')} disabled={busy} onClick={() => void remove()} aria-label={`Delete ${zone.name}`}>{busy ? 'Deleting…' : 'Delete'}</button>
        </>
      )}
    </li>
  );
}
