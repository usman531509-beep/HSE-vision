'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { cameraApi } from '@/lib/camera/api';
import { ZONE_LIMITS } from '@/lib/camera/constants';
import { FRAME } from '@/lib/camera/geometry';
import { ZONE_KINDS, zoneEvents, zoneKindDef } from '@/lib/camera/labels';
import type { Camera, Point, Zone, ZoneKind } from '@/lib/camera/types';
import { useCamera } from '../../../camera/state';
import { useConfirm } from '../../../confirm';
import { btn, cx, Icon, meta } from '../../../ui';
import { Step } from './step';
import { DraftShape, FrameLayer, ZoneShape } from '../overlay';
import { Select } from '../../../select';
import { field, fieldLabel } from '@/components/camera/fields';

const MIN_POINTS = ZONE_LIMITS.minPoints;
/** Swatch colour per area kind, matching the overlay (zoneKindDef tone). */
const SWATCH: Record<'act' | 'watch', string> = { act: 'bg-act', watch: 'bg-watch' };

type LiveStill = { state: 'none' | 'loading' } | { state: 'ok'; src: string } | { state: 'failed'; text: string };

/** A still taken from the camera's saved live address, for a camera that has no analysed video to draw on. The server
    fills in the saved password from the camera id. */
function useLiveStill(camera: Camera, wanted: boolean): [LiveStill, () => void] {
  const [still, setStill] = useState<LiveStill>({ state: 'none' });
  const [attempt, setAttempt] = useState(0);
  // Taken by itself when step 4 opens, so drawing needs no extra click; Try again bumps `attempt`.
  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    setStill({ state: 'loading' });
    cameraApi.testStream(camera.streamUrl, camera.id)
      .then(({ preview }) => { if (!stale) setStill({ state: 'ok', src: preview }); })
      .catch((err: Error) => { if (!stale) setStill({ state: 'failed', text: err.message }); });
    return () => { stale = true; };
  }, [wanted, attempt, camera.id, camera.streamUrl]);
  return [still, () => setAttempt((n) => n + 1)];
}

/** Draw areas on a still from the camera, each of a kind that decides what the rules do with it (FR-B2).
    Areas are polygons in video pixels. */
export function ZoneEditor() {
  const { camera, videos, zones, events, saveZone } = useCamera();
  const videoStill = videos.find((v) => v.cameraId === camera.id && v.poster)?.poster;
  const [live, retake] = useLiveStill(camera, !videoStill && !!camera.streamUrl);
  const still = videoStill ?? (live.state === 'ok' ? live.src : undefined);
  const camZones = zones.filter((z) => z.cameraId === camera.id);
  const [draft, setDraft] = useState<Point[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ZoneKind>('restricted');
  const defaultName = `${zoneKindDef(kind).label} ${camZones.filter((z) => z.kind === kind).length + 1}`;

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
    <Step n={4} tour="setup-zones" title="No-go areas" optional done={camZones.length > 0} hint="Click the picture to mark the corners of a place people or vehicles must not enter. Each area is kept as soon as you save it.">
      {still ? (
        <div className="relative aspect-video w-full max-w-[760px] overflow-hidden rounded-[18px] bg-cam text-cam-ink">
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
        </div>
      ) : (
        // No picture yet: one line, not an empty dark box.
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-[10px] bg-sunk px-4 py-3.5 text-[13px] text-ink-2">
          <Icon name={live.state === 'loading' ? 'refresh' : 'camera'} className={cx('size-4 flex-none', live.state === 'loading' && 'animate-spin motion-reduce:animate-none')} />
          <span className="min-w-0 flex-1">
            {live.state === 'loading' ? 'Taking a picture from the camera…'
              : live.state === 'failed' ? `Could not get a picture from the camera: ${live.text}`
                : 'No picture to draw on yet. Connect the camera in step 2, or upload a video in step 5.'}
          </span>
          {live.state === 'failed' ? <button type="button" className={btn('light', 'sm')} onClick={retake}><Icon name="refresh" />Try again</button> : null}
        </div>
      )}

      {still ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Kind" className="min-w-45" value={kind} onChange={setKind} describedBy="zone-kind-hint"
              options={ZONE_KINDS.map((k) => [k, zoneKindDef(k).label] as const)}
            />
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <span className={fieldLabel}>Area name</span>
              <input className={field} value={name} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="button" className={btn('light')} disabled={!draft.length} onClick={() => setDraft((d) => d.slice(0, -1))}><Icon name="undo" />Undo corner</button>
            <button type="button" className={btn('light')} disabled={!draft.length} onClick={() => setDraft([])}>Clear</button>
            <button type="button" className={btn('dark')} disabled={draft.length < MIN_POINTS || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save area'}</button>
          </div>
          <p className={meta} id="zone-kind-hint">{zoneKindDef(kind).hint}</p>
          <p className={meta} role="status">
            {draft.length
              ? `${draft.length} ${draft.length === 1 ? 'corner' : 'corners'} placed${draft.length < MIN_POINTS ? `. Place at least ${MIN_POINTS}.` : '. Ready to save.'}`
              : 'A person or vehicle counts as inside when the spot where it touches the floor is inside the area.'}
          </p>
        </>
      ) : null}

      <ul className="flex flex-col">
        {camZones.map((z) => {
          const hits = events.filter((e) => e.zoneId === z.id);
          return <ZoneRow key={z.id} zone={z} hits={hits.length} reviewed={hits.filter((e) => e.review !== 'needs_review').length} />;
        })}
        {!camZones.length && still ? <li className={meta}>No areas for this camera yet.</li> : null}
      </ul>
    </Step>
  );
}

const countOf = (n: number) => `${n} ${n === 1 ? 'event' : 'events'}`;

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
        ? `Nothing will be checked against this area any more. Its ${countOf(hits)}${reviewed ? `, including ${reviewed} already reviewed,` : ''} will be removed from the events.`
        : 'Nothing will be checked against this area any more.',
    });
    if (!ok) return;
    setBusy(true);
    await deleteZone(zone.id);
    setBusy(false);
  };

  return (
    <li className="flex min-h-[56px] flex-wrap items-center gap-3 border-t border-line px-1 py-2.5 first:border-t-0">
      <span className={cx('size-2.5 flex-none rounded-[2px]', SWATCH[zoneKindDef(zone.kind).tone])} aria-hidden="true" />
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
              {zoneKindDef(zone.kind).label} · {zone.points.length} corners · {zoneEvents(zone.kind).length
                ? `${hits ? countOf(hits) : 'no events'} found in this camera’s videos`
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
