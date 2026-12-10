'use client';

/* Camera module state, shared by Camera analysis and Camera setup (mounted by app/camera/layout.tsx).
   Loads from the camera API, saves every change through it, and polls uploads until analysis finishes.
   Events come from the server, which runs the rules; this only adds the review decisions. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cameraApi, type CameraData } from '@/lib/camera/api';
import { PREVIEW_MESSAGE, uploadProblem } from '@/lib/camera/constants';
import { modeOf } from '@/lib/camera/rule-modes';
import { sightingsOf } from '@/lib/camera/rules';
import type { Camera, CameraEvent, EventType, GearSighting, Point, ReviewRecord, RuleMode, Video, ZoneKind } from '@/lib/camera/types';
import { LoadPanel, Notice, PreviewBanner } from './status-panel';

const POLL_MS = 1500;

interface Selection { camId: string; videoId: string | null; eventId: string | null }

interface CameraApi extends CameraData, Selection {
  /** Events of every analysed video, as stored by the server, with review decisions applied. */
  events: CameraEvent[];
  sightings: GearSighting[];
  camera: Camera;
  video: Video | null;
  selectCamera: (id: string) => void;
  selectVideo: (id: string) => void;
  selectEvent: (id: string | null) => void;
  /** Saves a reviewer's decision (FR-D3); shown at once, put back if the server refuses it. */
  review: (eventId: string, rec: ReviewRecord) => void;
  /** Puts a use case live or in shadow mode (FR-C4); shown at once, put back if the server refuses it. */
  setRuleMode: (type: EventType, mode: RuleMode) => void;
  /** Resolves true when saved; on failure the reason is shown in the notice bar. */
  saveCamera: (c: Camera) => Promise<boolean>;
  /** Resolves true when added; the new camera is then selected. */
  addCamera: () => Promise<boolean>;
  deleteCamera: (id: string) => Promise<boolean>;
  saveZone: (cameraId: string, name: string, kind: ZoneKind, points: Point[]) => Promise<boolean>;
  renameZone: (id: string, name: string) => Promise<boolean>;
  deleteZone: (id: string) => Promise<boolean>;
  deleteVideo: (id: string) => Promise<boolean>;
  upload: (cameraId: string, file: File) => Promise<void>;
  /** Camera setup shows only the chosen camera, for a first camera added from Get started, instead of every camera. */
  setupFocus: boolean;
  setSetupFocus: (on: boolean) => void;
  /** Re-reads everything from the server, e.g. after a live clip arrived. Keeps the current selection. */
  reload: () => void;
}

const Ctx = createContext<CameraApi | null>(null);
const firstVideoOf = (videos: Video[], camId: string) => videos.filter((v) => v.cameraId === camId).at(-1)?.id ?? null;
/** Review decisions minus those whose event id matches. */
const dropReviews = (reviews: Record<string, ReviewRecord>, match: (eventId: string) => boolean) =>
  Object.fromEntries(Object.entries(reviews).filter(([id]) => !match(id)));
const isBusy = (v: Video) => (v.status === 'uploaded' || v.status === 'processing') && !v.id.startsWith('local-');

export function CameraProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CameraData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sel, setSel] = useState<Selection>({ camId: '', videoId: null, eventId: null });
  const [notice, setNotice] = useState<string | null>(null);
  const [setupFocus, setSetupFocus] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    cameraApi.load()
      .then((d) => {
        setData(d);
        setSel((s) => (s.camId ? s : { camId: d.cameras[0]?.id ?? '', videoId: firstVideoOf(d.videos, d.cameras[0]?.id ?? ''), eventId: null }));
      })
      .catch((err: Error) => setLoadError(err.message));
  }, []);
  useEffect(load, [load]);

  const patchData = useCallback((u: (d: CameraData) => Partial<CameraData>) => setData((d) => (d ? { ...d, ...u(d) } : d)), []);
  const putVideo = useCallback((v: Video, replaceId = v.id) => patchData((d) => ({ videos: d.videos.map((x) => (x.id === replaceId ? v : x)) })), [patchData]);
  const fail = useCallback((what: string) => (err: Error) => setNotice(`${what}: ${err.message}`), []);

  /** Re-reads the events after a change that made the server re-run the rules. */
  const reloadEvents = useCallback(
    () => cameraApi.events().then((ev) => patchData(() => ({ events: ev }))).catch(fail('Events not updated')),
    [patchData, fail],
  );

  // Poll every video the vision service is still working on.
  const busyIds = (data?.videos ?? []).filter(isBusy).map((v) => v.id).join(',');
  const inFlight = useRef(false);
  useEffect(() => {
    if (!busyIds) return;
    const timer = setInterval(() => {
      if (inFlight.current) return;
      inFlight.current = true;
      Promise.all(busyIds.split(',').map((id) => cameraApi.status(id)
        .then((v) => { putVideo(v); if (v.status === 'completed') return reloadEvents(); })
        .catch(fail('Could not check analysis'))))
        .finally(() => { inFlight.current = false; });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [busyIds, putVideo, reloadEvents, fail]);

  const sightings = useMemo<GearSighting[]>(() => (data?.videos ?? []).flatMap(sightingsOf), [data?.videos]);

  const events = useMemo<CameraEvent[]>(
    () => (data?.events ?? []).map((e): CameraEvent => {
      const r = data?.reviews[e.id];
      // Shadow mode follows the rule that raised the event, so a reclassification does not change it.
      const shadow = modeOf(data?.modes ?? {}, e.type) === 'shadow';
      // A reclassified event shows as its new type everywhere; the detected type stays for the record.
      return r?.reclass && r.reclass !== e.type
        ? { ...e, ...r, type: r.reclass, detectedType: e.type, shadow }
        : { ...e, review: r?.review ?? 'needs_review', reason: r?.reason, mergedInto: r?.mergedInto, decidedAt: r?.decidedAt, shadow };
    }),
    [data?.events, data?.reviews, data?.modes],
  );

  const api = useMemo<CameraApi | null>(() => {
    if (!data || !data.cameras.length) return null;
    const camera = data.cameras.find((c) => c.id === sel.camId) ?? data.cameras[0];
    /** In the read-only preview, explain instead of calling a server that will refuse. */
    const previewOnly = (): boolean => {
      if (data.readOnly) setNotice(PREVIEW_MESSAGE);
      return data.readOnly;
    };
    return {
      ...data, ...sel, events, sightings, camera, reload: load, setupFocus, setSetupFocus,
      video: data.videos.find((v) => v.id === sel.videoId) ?? null,
      selectCamera: (id) => setSel({ camId: id, videoId: firstVideoOf(data.videos, id), eventId: null }),
      selectVideo: (id) => setSel((s) => ({ ...s, videoId: id, eventId: null })),
      selectEvent: (id) => setSel((s) => ({ ...s, eventId: id })),
      review: (eventId, rec) => {
        const before = data.reviews[eventId];
        const set = (value: ReviewRecord | undefined) => patchData((d) => {
          const reviews = { ...d.reviews };
          if (value && (value.review !== 'needs_review' || value.reclass)) reviews[eventId] = value; else delete reviews[eventId];
          return { reviews };
        });
        set({ ...rec, decidedAt: new Date().toISOString() });
        // The preview keeps decisions for this visit only, so reviewing can still be tried out.
        if (data.readOnly) return;
        cameraApi.review(eventId, rec)
          .then(({ eventId: _id, ...saved }) => set(saved))
          .catch((err: Error) => { set(before); fail('Review not saved')(err); });
      },
      setRuleMode: (type, mode) => {
        const before = data.modes[type];
        const set = (m: RuleMode | undefined) => patchData((d) => ({ modes: { ...d.modes, [type]: m } }));
        set(mode);
        if (data.readOnly) return;
        cameraApi.setRuleMode(type, mode).catch((err: Error) => { set(before); fail('Mode not saved')(err); });
      },
      saveCamera: async (c) => !previewOnly() && cameraApi.saveCamera(c)
        .then((saved) => { patchData((d) => ({ cameras: d.cameras.map((x) => (x.id === saved.id ? saved : x)) })); void reloadEvents(); return true; })
        .catch((err: Error) => { fail('Camera not saved')(err); return false; }),
      addCamera: async () => !previewOnly() && cameraApi.addCamera()
        .then((cam) => { patchData((d) => ({ cameras: [...d.cameras, cam] })); setSel({ camId: cam.id, videoId: null, eventId: null }); return true; })
        .catch((err: Error) => { fail('Camera not added')(err); return false; }),
      saveZone: async (cameraId, name, kind, points) => !previewOnly() && cameraApi.addZone(cameraId, name, kind, points)
        .then((z) => { patchData((d) => ({ zones: [...d.zones, z] })); void reloadEvents(); return true; })
        .catch((err: Error) => { fail('Area not saved')(err); return false; }),
      deleteCamera: async (id) => !previewOnly() && cameraApi.deleteCamera(id)
        .then(() => {
          const rest = data.cameras.filter((c) => c.id !== id);
          patchData(() => ({ cameras: rest }));
          setSel({ camId: rest[0].id, videoId: firstVideoOf(data.videos, rest[0].id), eventId: null });
          return true;
        })
        .catch((err: Error) => { fail('Camera not deleted')(err); return false; }),
      renameZone: async (id, name) => !previewOnly() && cameraApi.renameZone(id, name)
        .then((z) => { patchData((d) => ({ zones: d.zones.map((x) => (x.id === z.id ? z : x)) })); void reloadEvents(); return true; })
        .catch((err: Error) => { fail('Area not renamed')(err); return false; }),
      deleteZone: async (id) => !previewOnly() && cameraApi.deleteZone(id)
        .then(() => {
          patchData((d) => ({ zones: d.zones.filter((z) => z.id !== id), reviews: dropReviews(d.reviews, (e) => e.includes(`:zone:${id}:`)) }));
          void reloadEvents();
          return true;
        })
        .catch((err: Error) => { fail('Area not deleted')(err); return false; }),
      deleteVideo: async (id) => !previewOnly() && cameraApi.deleteVideo(id)
        .then(() => {
          const rest = data.videos.filter((v) => v.id !== id);
          patchData((d) => ({
            videos: d.videos.filter((v) => v.id !== id),
            events: d.events.filter((e) => e.videoId !== id),
            reviews: dropReviews(d.reviews, (e) => e.startsWith(`${id}:`)),
          }));
          setSel((s) => (s.videoId === id ? { ...s, videoId: firstVideoOf(rest, s.camId), eventId: null } : s));
          return true;
        })
        .catch((err: Error) => { fail('Video not deleted')(err); return false; }),
      upload: async (cameraId, file) => {
        if (previewOnly()) return;
        // A placeholder row shows "Uploading" straight away; the server's row replaces it.
        const localId = `local-${Date.now()}`;
        // Check size and type here first, so a wrong file fails at once instead of after a long upload.
        const rejected = uploadProblem(file.name, file.type, file.size);
        patchData((d) => ({ videos: [...d.videos, {
          id: localId, cameraId, fileName: file.name, src: '', recordedAt: rejected ? 'Not uploaded' : 'Uploading…', durationS: 0, fps: 25,
          status: rejected ? 'failed' : 'uploaded', progress: 0, error: rejected ?? undefined,
        }] }));
        setSel({ camId: cameraId, videoId: localId, eventId: null });
        if (rejected) return;
        try {
          const saved = await cameraApi.upload(cameraId, file);
          putVideo(saved, localId);
          setSel((s) => (s.videoId === localId ? { ...s, videoId: saved.id } : s));
        } catch (err) {
          patchData((d) => ({ videos: d.videos.map((v) => (v.id === localId ? { ...v, status: 'failed', error: (err as Error).message } : v)) }));
        }
      },
    };
  }, [data, sel, events, sightings, setupFocus, load, patchData, putVideo, reloadEvents, fail]);

  if (!api) return <LoadPanel error={loadError ?? (data && !data.cameras.length ? 'No cameras are set up yet.' : null)} onRetry={load} />;
  return (
    <Ctx.Provider value={api}>
      {api.readOnly ? <PreviewBanner /> : null}
      {notice ? <Notice text={notice} onClose={() => setNotice(null)} /> : null}
      {children}
    </Ctx.Provider>
  );
}

export function useCamera(): CameraApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCamera must be used inside <CameraProvider>');
  return v;
}
