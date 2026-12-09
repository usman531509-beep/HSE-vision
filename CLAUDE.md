# HSE Vision — team instructions for Claude

Shared by the whole team. **Anyone may edit this file**: when you learn something the next person (or their Claude) should know, add it here in the relevant section, in the same PR as your work. Keep entries short and delete anything that stops being true.

## What this project is

Visual HSE: a Health, Safety and Environment monitoring product for factories.

| Path | Role |
|---|---|
| `src/`, `build.py`, `fonts/` | Static prototype. `python build.py` inlines it into one offline `Visual HSE.html`. |
| `web/` | The main Next.js app (pages under `web/app`, UI in `web/components`, data/config in `web/lib`). Includes the HeatShield heat-risk module, the live 3D spatial site view, and Camera analysis (`/camera`, `/camera/setup`). |
| `web/lib/station/`, `web/components/views/station/` | Petrol-station pack for the camera module (SOP rules, station area kinds, their events and live-panel section). Joined to the camera core only through `web/lib/camera/packs.ts` and `web/components/camera/packs.ts`; switched off with `NEXT_PUBLIC_STATION_PACK=off`. Kept apart so it can become its own project. |
| `HSE_Camera_Module_Docs/` | Plan for the camera module: PPE detection, person tracking, restricted-zone alerts and spill detection on recorded factory video. |
| `vision-service/` | Python FastAPI service for Camera analysis uploads and live streams: converts the clip, detects and tracks people (YOLO + ByteTrack), and, through the station pack (`vision-service/station/`, loaded only by `packs.py`), checks petrol-station SOP rules with the team's YOLO26 models. Setup in its README. |
| `DESIGN.md` | Visual language for the prototype. Read before changing UI. |
| `_backup/` | Original HTML. Do not edit. |

## Git workflow

- Everyone works on their **own branch** (for example `arham/dev`). Never commit or push directly to `main`.
- Before starting any work: `git checkout <your-branch> && git pull origin main`.
- When work is ready: push your branch and open a **pull request into `main`**. The admin reviews and merges. Do not merge your own PR.
- Commit and push as yourself: your own GitHub account and your own configured name and email. Never use a shared account or SSH key, and never override identity with `git -c user.name=` or `-c user.email=`.
- Remote is `usman531509-beep/HSE-vision`, reached over SSH through the `github-qubit` host alias (key `id_ed25519_qubit`). Check `ssh -T git@github-qubit` greets your own account before pushing.

## Tooling rules

- Package manager is **pnpm** only. Never npm, npx, yarn or bun. `web/pnpm-lock.yaml` is the lockfile; commit it with dependency changes.
- Verify with `pnpm run typecheck` (run inside `web/`; it runs `next typegen` first so route types exist). Do not run a production build to hunt for errors, and do not open a browser or take screenshots unless asked.
- `web/` uses a Next.js version with breaking changes. Read the relevant guide in `web/node_modules/next/dist/docs/` before writing Next.js code. See `web/AGENTS.md`.

## Code and UI conventions

- DRY, KISS, YAGNI. Declare each route, color, API path and constant once and reference it everywhere.
- One responsibility per file. Feature modules must not import from each other; shared code goes in a common location (`web/lib`, `web/components`).
- async/await over callbacks, early returns over nesting, explicit error handling, comments explain why not what.
- Containers are separated by background contrast and shadow, not borders. Interactive states change background color. Focus styles must always be visible; icon-only controls need accessible labels.
- Modals go through one global provider, trap focus, close on Escape and overlay click, and have an accessible title.

## Notes from the team

Add dated, one-line learnings below (gotchas, decisions, "don't do X because Y").

- 2026-11-26 · Camera module data lives in SQLite (`node:sqlite`, Node ≥ 22.13) at `web/data/`, git-ignored and seeded with sample clips on first run. On Vercel (read-only disk) it runs as a read-only preview from memory; set `CAMERA_STORAGE=local` on a server with a disk to save.
- 2026-11-26 · With `cacheComponents` on, GET route handlers that read SQLite must call `await connection()` first, or they are prerendered at build. API handlers are wrapped by `web/lib/server/route.ts`, which calls `unstable_rethrow` so Next's own signals pass through.
- 2026-11-26 · `error.tsx` in this Next version receives `retry`, not `reset`.
- 2026-11-26 · Load third-party model weights as ONNX, not `.pt`: a `.pt` file is a pickle and can run code. Pin the download to a revision and check its SHA-256 (see `vision-service/ppe.py`).
- 2026-11-26 · Camera events are stored server-side (`events` table) and rebuilt by `refreshEvents` in `camera-db.ts` whenever a video completes or a camera, area or gear rule changes. Any new write that can change events must call it (outside a transaction). Reviews stay in their own table keyed by the deterministic event id. It rebuilds a whole camera at a time, because repeats of the same rule within `EVENT_MERGE_WINDOW_S` are merged into one event across that camera's live clips (FR-C2, `lib/camera/merge.ts`).
- 2026-11-26 · Live cameras: the vision service (`live.py`) cuts each stream into clips and calls `/api/cameras/[id]/live/[clipId]`; the app imports a clip like an upload and keeps it only if it produced events. Test locally with OBS through MediaMTX (vision-service README, "Connecting cameras"). When testing the API from Git Bash, send non-ASCII text (for example "·") with Node, not curl: curl sends it in the Windows code page and corrupts it.
- 2026-11-26 · Heat tab's 7-day outlook uses the live Open-Meteo forecast (free, no key) through `/api/heat/outlook`: fetched server-side in a `'use cache'` helper (`cacheLife('hours')`), and the route calls `await connection()` so a build never bakes in a failed fetch. Site coordinates live in `web/lib/heat/outlook/config.ts`.
- 2026-11-26 · Tailwind v4 does not pick between two classes for the same property by their order (`bg-sunk` plus `bg-paper`, `h-11` plus `h-7`). Use the `!` override (as `Card` does with `bg-sage!`) or let the caller replace the default class.
- 2026-11-30 · Petrol-station SOP (`vision-service/station/sop.py`): the hse_ml models are exported to ONNX with `python -m station.export_sop` (checks the `.pt` hashes first) and pinned by SHA-256 in `sop.MODELS`. The vision service confirms SOP findings itself (state spans live clips) and sends them as `sop.events`; the web app only maps them to events. Event type names are shared with `SopRule` in `web/lib/station/types.ts`.
- 2026-11-30 · OBS cannot serve a stream: run MediaMTX, point OBS at `rtmp://127.0.0.1:1935` (key `live`) and give the camera `rtsp://127.0.0.1:8554/live`.
- 2026-11-30 · Live streams are decoded by one `ffmpeg` child process per camera (`_FFmpegCapture` in `live.py`), RTSP over TCP. OpenCV's in-process FFmpeg segfaulted the whole vision service on Hikvision H.265 streams; do not go back to `cv2.VideoCapture` for network streams.
- 2026-11-30 · macOS 15 blocks LAN access per app: if every `192.168.x.x` address (even the router) gives "No route to host", allow the app (VS Code / Terminal) under System Settings → Privacy & Security → Local Network, then restart it and the vision service.
- 2026-11-30 · Live picture minutes behind the camera = frames not read fast enough, so the RTSP/TCP stream queues up. Causes seen: two vision services running at once (start uvicorn with `--timeout-graceful-shutdown 3`, an open MJPEG view blocks shutdown) and models taking every core (`TORCH_THREADS` in `live.py`). Check lag by comparing the camera's on-screen clock with the real time.
- 2026-12-01 · Event evidence (FR-B4): `lib/server/evidence.ts` asks the vision service (`/evidence`, `evidence.py`) for a 10–20 s clip and boxed key frame per event, after an upload completes or a live clip is kept, and again whenever the file route (`kind=event-clip|event-frame&event=<id>`) finds one missing. Sample videos have no stored file, so they keep the contact-sheet still.
- 2026-12-01 · Store and forward (FR-B5): a live clip the app cannot take is kept by `vision-service/outbox.py` and resent; so `importClip` must stay idempotent (an already imported clip answers 'kept', never 404, or the service deletes it), and a late clip's `created_at` is set from its own `recorded_at`.
- 2026-12-01 · Triage console (`/camera/triage`, FR-D1–D4): severity, response time and priority live in `web/lib/camera/triage.ts`; decisions (`reviews` table: review, reason, reclass, merged_into, updated_at) are made through `components/camera/review-actions.tsx`, shared with Recorded analysis. A reclassified event shows as its new type everywhere (`detectedType` keeps the original). Shared camera UI goes in `components/camera/`, not in a view folder.
- 2026-12-01 · Area kinds (FR-B2): `zones.kind`. The core has `restricted`; packs add theirs (`ZoneKindDef`, with the `entry` event it raises, if any). Look kinds and event types up with `zoneKindDef` / `eventDef` (labels.ts), never by indexing a record: a stored type whose pack is off falls back to its name. All entry events keep the `:zone:<zone id>:` id that `deleteZone` relies on.
- 2026-12-01 · Station-specific code goes in the station pack (`web/lib/station`, `web/components/views/station`, `vision-service/station`), never in camera core. In the vision service the only door is `packs.py` (`VISION_STATION=off` switches it off; results then carry `sop: null`, never a missing key, because `node:sqlite` cannot bind undefined). The core offers extension points (`CameraPack` in `lib/camera/pack.ts`: event types with label/severity/group/rule/note, area kinds, `eventsFromVideo`, `zoneContext`, `resultKeys`, `liveStatus`; UI slots in `components/camera/pack-slots.ts`). The pack imports the core, never the other way, except the two registry files. A pack's `resultKeys` are videos columns of the same name, added on start.
- 2026-12-01 · Priority (FR-C3) = severity × confidence × repeats × site risk (per camera, `cameras.site_risk`) × accepted history (30 days). `priority(e, ctx)` is pure; build `ctx` with `priorityContexts` from *all* events, never a filtered list, or filters change scores.
- 2026-12-01 · AI description (FR-C1): `vision-service/vlm.py` asks a local Ollama for `events/<name>.txt` after the key frame and clip, only when `VISION_VLM_URL` and `VISION_VLM_MODEL` are set. The file route's `kind=event-note` never triggers evidence when missing (there is none without a VLM). Test without Ollama with a stdlib HTTP server that answers `/api/generate` with `{"response": "..."}`.
- 2026-12-01 · Training export (FR-D5, `/api/camera/training-export`, card on Triage): YOLO zip built from decisions (`lib/camera/training.ts`, store-only zip in `lib/server/zip.ts`, no dependency). It needs the unmarked `events/<name>.raw.jpg` that `evidence.py` now writes beside the boxed key frame; events decided earlier are listed in `skipped.csv` and their frames are requested, so export again. YOLO class ids are positions in `TRAINING_CLASSES` (EVENT order): only append event types.
- 2026-12-01 · Incidents (FR-D6) live in the `incidents` table (`lib/server/incidents.ts`); the reviews route calls `syncIncident` after every decision (rules in `lib/camera/decisions.ts`: accept/escalate files one per event, undo removes it only while `open`). The sample incidents in `lib/data.ts` remain only for the RCA reasoning.
- 2026-12-01 · Shadow mode (FR-C4): `rule_modes` table, edited in the Rules card on Camera setup. Mode follows the detected type (not a reclass). Shadow events have `shadow: true` in camera state: use `needsResponse` for timers/lateness and `liveOnly` for totals.
- 2026-12-01 · Per-camera check rate (FR-A2, `cameras.check_fps`, `CHECK_FPS` in `lib/camera/constants.ts`): a camera PUT re-sends the stream to the vision service when the address *or* the rate changes. `live.py` paces detection by `StreamConfig.rate`; old `streams.json` entries without `check_fps` fall back to `VISION_LIVE_FPS`.
- 2026-12-01 · Cars, motorcycles, bottles (FR-B1) come from the same yolo11s pass as people (`pipeline.OBJECTS`, `split_boxes`) and are stored separately as `video.objects`, so `tracks` stays people-only and the person rules are untouched. Rickshaw is not a COCO class: it needs a trained model.
- 2026-12-01 · ONVIF discovery (FR-A1, `vision-service/discover.py`, `/api/streams/discover`) parses answers from any device on the LAN: it refuses XML with a DTD (ElementTree has no entity-bomb defence) and the web app re-checks every field (`lib/camera/discovery.ts`).
- 2026-12-09 · Tracked objects raise events: `walkway` areas (core) give `vehicle_in_walkway` for cars and motorcycles (`ZoneKindDef.vehicleEntry`), pump islands (station pack) give `bottle_at_pump`. Both reuse `insideRuns` (`lib/camera/runs.ts`), the same confirm-time check as person entries; their events have `trackId: 0` and the object's `box`. An event type can start in shadow with `EventDef.defaultMode` (`bottle_at_pump` does); `rule_modes` stores only modes that differ from the default. Use `zoneEvents(kind)` to ask whether an area raises anything.
- 2026-12-09 · Sample cameras: `lib/camera/demo.ts`. A sample added after the first release goes in `LATER_SAMPLES` with a higher `SAMPLE_VERSION`; older databases get it once on start (`addLaterSamples`, recorded in `PRAGMA user_version`), so a deleted sample stays deleted. CAM 21 *Vehicle ramp* (Mixkit clip) holds the vision service's real, unedited output and raises *Vehicle in walkway* in its Pedestrian lane.
- 2026-12-09 · Camera setup's live picture is a guided flow (`components/views/camera/setup/source-*.tsx`, `recorder-fields`, `picture-check`). Recorder brands (Hikvision, Dahua) and typed rtsp:// addresses are in `lib/camera/stream.ts`; masking works on any `user:pass@` address. "Check the picture" gets one frame from `vision-service/probe.py`, which answers a failure *code*; `lib/camera/stream-failures.ts` words it. To test without a recorder, run MediaMTX with a read password and publish a sample mp4 to `Streaming/Channels/101`.
