# 07 — Status and Roadmap

Where the camera module stands and what can be worked on next. Update this file in the same PR as the work.
Last updated: 2026-12-09.

## Done

### Pages

| Page | What it does | Where |
|---|---|---|
| Camera analysis (`/camera`) | Recorded tab: video with person boxes and IDs, events, evidence, review, analytics. Live tab: the sample floor (mock camera wall, floor plan, sensors) | `web/components/views/camera` |
| Camera setup (`/camera/setup`) | Cameras (required gear, confirm time, site risk), areas of each kind drawn on a still, videos, and the Rules card (live or shadow per rule) | `web/components/views/camera/setup` |
| Triage (`/camera/triage`) | Queue sorted by priority, event view with clip and key frame, decisions (accept, reject with a reason, escalate, merge, reclassify), response timers, training-data download | `web/components/views/triage` |
| Incidents (`/incidents`) | Incidents filed from accepted or escalated camera events, with key frame, clip and a link back to the event | `web/app/(app)/incidents` |

### Analysis and rules

| Area | What works | Where |
|---|---|---|
| Upload and analysis | Upload → convert → detect people, cars, motorcycles, bottles → track (YOLO11 + ByteTrack) → rules → events | `vision-service/pipeline.py` |
| Safety gear | Helmet, vest, gloves and mask checked on uploads (safetyvision-yolov8 v2, ONNX, pinned SHA-256). Hairnet cannot be checked | `vision-service/ppe.py` |
| Area kinds (FR-B2) | Core: **Restricted area** (a person walking in is an event) and **Walkway** (a car or motorcycle driving in is an event). Station pack: tank area, generator, decant bay, pump island | `web/lib/camera/labels.ts`, `web/lib/station/labels.ts` |
| Tracked objects (FR-B1) | Cars, motorcycles and bottles from the same YOLO pass. Vehicles raise **Vehicle in walkway**; bottles held at a pump island raise **Bottle at a pump** (station pack, starts in shadow) | `web/lib/camera/rules.ts`, `web/lib/station/rules.ts` |
| Server-side events | Events are stored on the server and rebuilt when a video completes or a camera, area or rule changes. Decisions survive rebuilds | `web/lib/server/camera-db.ts` |
| Merge repeats (FR-C2) | The same rule on the same camera within 5 minutes is one event with a repeat count | `web/lib/camera/merge.ts` |
| Priority (FR-C3) | Severity × confidence × repeats × site risk × accepted history (30 days) | `web/lib/camera/triage.ts` |
| Shadow mode (FR-C4) | Each rule is live or shadow. Shadow events are reviewed but have no timer, no incident and stay out of totals. The Rules card shows each rule's precision. A rule can start in shadow (`EventDef.defaultMode`) | `web/lib/camera/rule-modes.ts` |
| Evidence (FR-B4) | A 10–20 s clip and a boxed key frame per event, made by the vision service | `vision-service/evidence.py`, `web/lib/server/evidence.ts` |
| AI description (FR-C1, optional) | A plain-language note per event from a local Ollama model, when `VISION_VLM_URL` and `VISION_VLM_MODEL` are set | `vision-service/vlm.py` |
| Triage decisions (FR-D1–D4) | Accept, reject with a reason, escalate, merge, reclassify; response timers and late flags | `web/lib/camera/decisions.ts`, `triage.ts` |
| Training export (FR-D5) | YOLO zip from decisions: accepted events as labelled positives, clear rejections as hard negatives | `web/lib/camera/training.ts`, `/api/camera/training-export` |
| Incidents (FR-D6) | Accepting or escalating a live event files one incident; undo removes it while still open | `web/lib/server/incidents.ts` |
| Station pack | Petrol-station SOP checks (fire, smoking, spill, tanker moved, extinguisher, attendant, cones, vest near the tanker) kept apart from the core. Off with `NEXT_PUBLIC_STATION_PACK=off` (web) and `VISION_STATION=off` (service) | `web/lib/station`, `vision-service/station` |
| Storage | SQLite through `/api/*` routes; read-only preview on Vercel | `web/lib/server` |
| Multi-camera linking (doc 08, phase 1) | Live cameras with the same area recognise the same person by appearance (Re-ID). Live label "also CAM 03"; the event detail shows how the person looked on the other cameras. Evidence only, events unchanged | `vision-service/areas.py`, `components/camera/other-views.tsx` |
| Sample data | Five sample cameras. CAM 21 *Vehicle ramp* shows *Vehicle in walkway* from real detector output (two cars drive into its Pedestrian lane) | `web/lib/camera/demo.ts` |

### Taken out (2026-12-07)

Live cameras (DVR/NVR over RTSP, OBS, ONVIF discovery, per-camera check rate, outage log, live camera wall) were removed
from the web app. The vision service still has the code (`live.py`, `outbox.py`, `discover.py`, `outages.py`) so it can
come back, but nothing in the app calls it. Old databases have their saved stream addresses emptied on start.

## Known limits of the detectors (tested on the sample clips)
- Masks: found reliably.
- Wool caps and hairnets: often called helmets.
- Thin white work gloves: not found.
- Hairnet: no class in any public model.
- No-vest and mask: the model card's weakest classes.
- Bottles (COCO class): small at CCTV distance and easy to miss or mistake. That is why *Bottle at a pump* starts in
  shadow mode; switch it live under Camera setup → Rules once its precision is good enough.
- Vehicles: only cars and motorcycles. Rickshaws, forklifts and trucks other than COCO's are not found.

## Roadmap (not started)

### 1. Real site footage — waiting for clips
Collect short clips from the actual site cameras (different angles, lighting, distances), run them through the app,
review false and missed detections, and decide whether the gear model needs fine-tuning on labelled site footage.
Reviewing in Triage and downloading the training export (FR-D5) is the way to build that labelled set.

### 2. Spill detection — needs a dataset
- Public spill models found online were not trustworthy (unknown uploader, pickle weights only).
- Open-vocabulary detection (YOLO-World, prompts "liquid spill on floor", "puddle", "wet floor") is not good enough.
- Plan: download a labelled floor-spill dataset from Roboflow Universe (for example "Oil Spillage on Floor",
  about 5,000 images, CC BY 4.0; needs a free Roboflow account and API key), train a small YOLO model from the
  official base weights, test it on spill and no-spill clips, then on site footage.
- Events are labelled **Potential spill — review required** (see README).
- The station pack already has a *Fuel spill near the tanker* SOP rule from its own model; this item is a general
  floor-spill detector for factories.

### 3. More objects — needs a trained model
Rickshaws (and forklifts, if wanted) are not COCO classes. They need a model trained on labelled site footage, then a
rule like *Vehicle in walkway*.

### 4. Licence decision — business decision, needed before selling
Ultralytics YOLO and the gear model are AGPL-3.0: free for internal use and demos, but offering the product to
customers would require publishing its full source code. Options:

| Option | Cost | Work |
|---|---|---|
| A. Ultralytics Enterprise licence | Paid (quote from Ultralytics) | None |
| B. Switch to Apache/MIT models (RF-DETR or YOLOX, ByteTrack) and retrain the gear model | Free | About 1–2 weeks |
| C. Open-source the product under AGPL | Free | Only if the company agrees |

### 5. Live cameras — taken out, can come back
The service-side code works end to end with a simulated camera (see vision-service/README.md, "Live cameras"). Before
bringing it back into the app:
- From the site: camera stream addresses and passwords, and a PC on the camera network to run the vision service.
- A test with a real CCTV camera (only a simulated camera and one DVR have been tried).
- An NVIDIA GPU for more than one or two cameras: a laptop CPU manages about 2–3 frames a second for one camera.
- A retention rule for kept clips and their evidence (how long to keep them) and a disk-space limit. Not needed while
  only uploads exist: evidence is rebuilt from the uploaded video whenever it is missing.
- Camera passwords were stored in plain text in the database and the service's `streams.json`; protect both, or move
  them to a secrets store.

### 5b. Multi-camera, phases 2 and 3
See `08_MULTI_CAMERA_TRACKING.md`: gear verdicts pooled across cameras and one event per person per area (after
measuring phase 1 links on site footage), floor-plan calibration, door access records.

### 6. Alerts
Events exist on the server, so an alert (email, SMS, WhatsApp) can be sent when a live (not shadow) event is created.
Needs a choice of channel and provider. Not started.

### 7. Going live (hosting)
- Shared database (Postgres or Supabase) instead of the local SQLite file.
- Object storage for videos (S3, R2 or Supabase Storage); also avoids Vercel's 4.5 MB request limit.
- Host the vision service (Railway, Render, AWS…) with an API key between it and the website (there is none today:
  the service trusts anyone who can reach it).

### 8. Logins and roles
Anyone can edit, decide or delete today. Add sign-in and roles (for example viewer, reviewer, admin); decisions and
incidents should then record who made them.

### 9. Housekeeping
- Reorder docs 01–06 for the frontend-first plan.
- Click through the camera pages (analysis, setup, triage, incidents) in a browser before each release.
