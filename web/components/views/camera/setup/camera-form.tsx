'use client';

/* Steps 1 to 3 of setting up a camera (name and place, picture, safety gear) as one form with one Save, shown in a bar
   that floats at the bottom only while there is something to save. Rarely changed settings and Delete are folded away. */
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { CHECK_FPS, CONFIRM_OPTIONS } from '@/lib/camera/constants';
import { GEAR_LABEL, GEARS, MODEL_GEAR } from '@/lib/camera/labels';
import { setupProgress } from '@/lib/camera/setup-progress';
import { SITE_RISK, SITE_RISKS } from '@/lib/camera/triage';
import { maskStreamUrl } from '@/lib/camera/stream';
import type { Camera, Gear } from '@/lib/camera/types';
import { useCamera } from '../../../camera/state';
import { useConfirm } from '../../../confirm';
import { FoldCard } from '../../../fold-card';
import { btn, cx, Icon, meta, segBtn, segWrap } from '../../../ui';
import { field, fieldLabel } from '@/components/camera/fields';
import { LiveConnection } from './live-connection';
import { SourceField } from './source-field';
import { Step } from './step';

const RATES = Array.from({ length: CHECK_FPS.max - CHECK_FPS.min + 1 }, (_, i) => CHECK_FPS.min + i);
const SAVED_NOTE_MS = 2500;

/** Keyed by camera id, so the draft resets when another camera is picked. `children` (the optional steps) go between
    step 3 and More settings, outside the <form> because they hold forms of their own. */
export function CameraForm({ camera, onDirty, children }: { camera: Camera; onDirty: (dirty: boolean) => void; children: ReactNode }) {
  const formId = useId();
  const { saveCamera, zones, videos } = useCamera();
  const [draft, setDraft] = useState(camera);
  const [saved, setSaved] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);   // remounts the source field on Reset, so its inputs reset too
  const [saving, setSaving] = useState(false);
  const progress = setupProgress(camera, zones, videos);
  const sameSource = draft.streamUrl === camera.streamUrl;
  // Field by field: the saved camera's keys may come back in another order.
  // liveOn belongs to the switch, which saves on its own; the form neither compares nor sends it.
  const dirty = (Object.keys(camera) as (keyof Camera)[]).some((k) => k !== 'liveOn' && JSON.stringify(draft[k]) !== JSON.stringify(camera[k]));
  const edit = (u: Partial<Camera>): void => { setDraft((d) => ({ ...d, ...u })); setSaved(false); };
  const toggleGear = (g: Gear): void => edit({ requiredGear: draft.requiredGear.includes(g) ? draft.requiredGear.filter((x) => x !== g) : [...draft.requiredGear, g] });
  const reset = (): void => { setDraft(camera); setSaved(false); setSourceError(null); setResetKey((k) => k + 1); };

  // The camera list asks before switching away from unsaved changes; closing the tab asks too.
  useEffect(() => {
    onDirty(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent): void => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    const next = { ...draft, name: draft.name.trim() || camera.name, area: draft.area.trim(), streamUrl: draft.streamUrl.trim(), liveOn: camera.liveOn };
    const ok = await saveCamera(next);
    setSaving(false);
    if (!ok) return;
    // The saved camera comes back with its password masked: hold the draft the same way, so a password typed again
    // later still counts as a change.
    setDraft({ ...next, streamUrl: maskStreamUrl(next.streamUrl) });
    setSaved(true);
  };

  return (
    <>
      <form id={formId} onSubmit={(e) => void submit(e)} className="flex flex-col gap-(--gutter)">
      <Step n={1} tour="setup-name" title="Name and place" hint="So everyone knows which camera an alert came from." done={progress.placed}>
        <div className="grid grid-cols-2 gap-3 max-compact:grid-cols-1">
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabel}>Camera name</span>
            <input className={field} value={draft.name} placeholder="For example Loading bay door" onChange={(e) => edit({ name: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabel}>Where it is</span>
            <input className={field} value={draft.area} placeholder="For example Zone 4 · packing" onChange={(e) => edit({ area: e.target.value })} />
          </label>
        </div>
        <p className={meta}>Cameras with the same place follow one person between them.</p>
      </Step>

      <Step n={2} tour="setup-source" title="Where the picture comes from" hint="Pick what you have. You see a picture from it before you save." done={progress.picture}>
        <SourceField key={resetKey} cameraId={camera.id} value={draft.streamUrl} onChange={(streamUrl, problem) => { edit({ streamUrl }); setSourceError(problem); }} />
        {camera.streamUrl && sameSource ? <LiveConnection key={`${camera.streamUrl}:${camera.liveOn}`} camera={camera} /> : null}
      </Step>

      <Step n={3} tour="setup-gear" title="Safety gear to check" hint="Tick what everyone this camera sees must wear." done={progress.gear}>
        <div className="grid grid-cols-3 gap-2 max-nav:grid-cols-2 max-compact:grid-cols-1" role="group" aria-label="Safety gear everyone must wear">
          {GEARS.map((g) => {
            const on = draft.requiredGear.includes(g);
            return (
              <button key={g} type="button" aria-pressed={on} onClick={() => toggleGear(g)}
                className="flex min-h-12 items-center gap-2.5 rounded-[10px] bg-sunk px-3.5 py-2 text-left text-[13.5px] hover:bg-line aria-pressed:bg-sage">
                <span className={cx('grid size-4.5 flex-none place-items-center rounded-[5px]', on ? 'bg-ink text-lime' : 'bg-paper ring-1 ring-line-2')} aria-hidden="true">
                  {on ? <Icon name="check" className="size-3" stroke={3} /> : null}
                </span>
                <span className="flex flex-col">
                  {GEAR_LABEL[g]}
                  {MODEL_GEAR.includes(g) ? null : <span className="text-[11.5px] text-muted">Not checked by AI yet</span>}
                </span>
              </button>
            );
          })}
        </div>
      </Step>
    </form>

      {children}

      <FoldCard tour="setup-more" title="More settings" sub="How fast it checks, how sure it must be, how risky the place is, or delete this camera.">
        <MoreSettings draft={draft} edit={edit} />
        <DeleteCamera camera={camera} />
      </FoldCard>

      {dirty || saved ? (
        <div role="status" className="sticky bottom-4 z-10 flex flex-wrap items-center gap-2 self-center rounded-full bg-ink py-2 pr-2 pl-5 text-paper shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)]">
          <span className="mr-2 text-[13px]">{dirty ? sourceError ?? `Unsaved changes to ${camera.name}` : <span className="inline-flex items-center gap-1.5"><Icon name="check" className="size-4" />Saved</span>}</span>
          {dirty ? (
            <>
              <button type="button" className="h-9 rounded-full px-4 text-[13px] font-medium text-paper/80 hover:bg-white/10" onClick={reset}>Undo changes</button>
              <button type="submit" form={formId} className="h-9 rounded-full bg-lime px-5 text-[13px] font-semibold text-lime-ink hover:brightness-95 disabled:opacity-60" disabled={saving || !!sourceError}>
                {saving ? 'Saving…' : 'Save camera'}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function MoreSettings({ draft, edit }: { draft: Camera; edit: (u: Partial<Camera>) => void }) {
  return (
    <div className="flex flex-col gap-5">
      {draft.streamUrl ? (
        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel} id="rate-label">Pictures checked a second</span>
          <div className={cx(segWrap, 'self-start')} role="group" aria-labelledby="rate-label">
            {RATES.map((fps) => (
              <button key={fps} type="button" className={segBtn} aria-pressed={draft.checkFps === fps} onClick={() => edit({ checkFps: fps })}>
                {fps}{fps === CHECK_FPS.default ? ' (default)' : ''}
              </button>
            ))}
          </div>
          <p className={meta}>Higher finds things sooner but works the analysis computer harder. A laptop manages one or two cameras at 1 a second.</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className={fieldLabel} id="confirm-label">Raise an alert after it lasts</span>
        <div className={cx(segWrap, 'self-start')} role="group" aria-labelledby="confirm-label">
          {CONFIRM_OPTIONS.map(([frames, text]) => (
            <button key={frames} type="button" className={segBtn} aria-pressed={draft.confirmFrames === frames} onClick={() => edit({ confirmFrames: frames })}>{text}</button>
          ))}
        </div>
        <p className={meta}>Longer means fewer false alarms from one blurry moment, but very short entries can be missed.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={fieldLabel} id="risk-label">How risky this place is</span>
        <div className={cx(segWrap, 'self-start')} role="group" aria-labelledby="risk-label">
          {SITE_RISKS.map((r) => (
            <button key={r} type="button" className={segBtn} aria-pressed={draft.siteRisk === r} onClick={() => edit({ siteRisk: r })}>{SITE_RISK[r].label}</button>
          ))}
        </div>
        <p className={meta}>Alerts from riskier places go higher up the Triage list (low × {SITE_RISK.low.factor}, normal × {SITE_RISK.normal.factor}, high × {SITE_RISK.high.factor}).</p>
      </div>
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Deleting is allowed only for an empty camera that is not the last one; otherwise the dialog says what to remove. */
function DeleteCamera({ camera }: { camera: Camera }) {
  const { cameras, videos, zones, deleteCamera } = useCamera();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const nVideos = videos.filter((v) => v.cameraId === camera.id).length;
  const nZones = zones.filter((z) => z.cameraId === camera.id).length;

  const onDelete = async (): Promise<void> => {
    if (cameras.length <= 1) {
      await confirm({ notice: true, title: 'This is the only camera', body: 'Keep at least one camera. Add another camera before deleting this one.' });
      return;
    }
    if (nVideos || nZones) {
      await confirm({
        notice: true,
        title: `${camera.name} still has data`,
        body: (
          <>
            <p>Delete these first, then delete the camera:</p>
            <ul className="mt-2 list-disc pl-5">
              {nVideos ? <li>{plural(nVideos, 'video', 'videos')}: in step 5, Recorded videos</li> : null}
              {nZones ? <li>{plural(nZones, 'area', 'areas')}: in step 4, No-go areas</li> : null}
            </ul>
          </>
        ),
      });
      return;
    }
    const ok = await confirm({ danger: true, confirmLabel: 'Delete camera', title: `Delete ${camera.name}?`, body: 'The camera and its settings are removed. This cannot be undone.' });
    if (!ok) return;
    setBusy(true);
    await deleteCamera(camera.id);
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-sunk px-4 py-3">
      <span className={meta}>{nVideos || nZones ? `Has ${[nVideos && plural(nVideos, 'video', 'videos'), nZones && plural(nZones, 'area', 'areas')].filter(Boolean).join(' and ')}` : 'No videos or areas'}</span>
      <button type="button" className={cx(btn('light', 'sm'), 'text-act-ink')} disabled={busy} onClick={() => void onDelete()}>
        {busy ? 'Deleting…' : 'Delete camera'}
      </button>
    </div>
  );
}
