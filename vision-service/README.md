# HSE vision service

Runs person and safety-gear detection and tracking for **Cameras**: on uploaded videos, and on live camera streams
(see [Live cameras](#live-cameras)). For an upload, the web app saves the file, sends it here, and polls the job until it
finishes. This service does pipeline steps 1–4:

1. **Video**: converts the clip to 1280×720, 25 fps, H.264, and makes a poster and an evidence-thumbnail sheet
2. **Frames**: counts the frames to check
3. **Detect**: finds people, cars, motorcycles and bottles in each frame (YOLO, see [Objects](#objects)), and helmets,
   vests, gloves and masks 2.5 times a second (PPE model). With the station pack on, also checks the petrol-station
   SOP rules once a second, if the SOP models are installed (see [Station pack](#station-pack))
4. **Track**: gives each person and object a temporary number across frames (ByteTrack)

## Objects

Besides people, the same YOLO pass (COCO classes, `pipeline.OBJECTS`) finds **cars, motorcycles and bottles**. Asking
for more classes costs almost nothing: the network scores every class anyway. They are tracked like people, cleaned
the same way (flicker and weak tracks dropped) and returned as `objects` in every result, upload or live clip:
`{fps, w, h, classes, frames: [[seconds, [[number, x, y, w, h, conf, class], ...]], ...]}`. The live view boxes them in
blue and lists them under the picture. The web app's rules use them: a car or motorcycle in a **Walkway** area is a
*Vehicle in walkway* event, and (station pack) a bottle held at a **Pump island** is a *Bottle at a pump* event, which
starts in shadow mode because the COCO bottle class is unreliable at CCTV distance.

**Rickshaws are not available yet:** COCO has no rickshaw class, so they need a model trained on labelled site footage.

When a job ends, the service calls the web app back (`callback_url`). The app then reads the result, runs the rules
(restricted areas, safety gear) and stores the events, even if nobody has the page open.

## Safety-gear model

[safetyvision-yolov8 v2](https://huggingface.co/ayushgupta7777/safetyvision-yolov8) (YOLOv8s, 13 classes, test mAP@0.5 0.75).
It downloads on the first job to `models/ppe.onnx` (45 MB) from a pinned revision and is checked against a fixed SHA-256.
The ONNX file is used, not `best.pt`: a .pt file is a Python pickle and can run code when loaded.

How a verdict is made: each gear box is given to the tracked person it sits on, and each person needs at least 3 finds
for an item before anything is said. Worn and not-worn finds are weighed by confidence. With too few finds there is no
verdict, so the web app raises no event rather than guessing. If the model cannot be downloaded, videos are still
analysed for people and restricted areas, and the web app says gear was not checked.

Tested on the three sample clips:
- **Masks**: found reliably.
- **Wool caps and hairnets**: often called helmets (false "helmet worn").
- **Thin white work gloves**: not found.
- **Hairnets**: no class at all.
- **No-vest and mask**: the model card lists these as its weakest classes.

Every gear result is a "possible missing gear" event for a person to review, but before relying on it, test on real
footage from the site and fine-tune on labelled site footage if needed (see `HSE_Camera_Module_Docs/02_MODELS_AND_DATASETS.md`).

## Station pack

Everything specific to petrol stations lives in `station/`, kept apart from the core so it can become its own project.
The core (people, objects, gear, live streams, clips, evidence, discovery) runs on any site without it.

- **One hook point:** `packs.py` is the only core file that imports `station`. A pack implements `packs.Pack`
  (`name`, `health()`, `checker(live)`), and its checker `packs.Checker` (`interval_s`, `observe(t, frame)`,
  `result(events)`, `snapshot()`, `draw(view)`). The core calls the checker on sampled upload frames and, for live
  streams, on its own thread at `interval_s` (never more often than the camera's check rate); its events keep a live
  clip even with nobody in it.
- **On / off:** on by default; `VISION_STATION=off` switches it off. If the package fails to import, the error is
  logged and the service runs without it. Removing the `station/` folder leaves a working core.
- **What the web app gets:** results carry `sop: {checked, events: [{type, t, confidence, since_s, box}]}`, the live
  status `sop: {unloading, detections, rules}`, and `/health` lists `packs` and `sop_models`. With the pack off, or
  no SOP model installed, results and status carry `sop: null`.

### SOP rules

Checks fuel-tanker unloading and site safety with the team's own YOLO26 models (hse_ml v1.0.0, trained 2026-11-27 on
the devserver) and the rules from hse_ml `configs/sop_rules.yaml`. The rules are **proposed, not the official station
SOP**. Code: `station/sop.py`.

| Event | Rule | Needs | Raised after |
|---|---|---|---|
| Fire or smoke | No fire or smoke anywhere | fire | 3 checks in a row |
| Smoking at the station | No smoking | detector_v4, smoking | 2 checks in a row |
| Fuel spill near the tanker | No new spill near a parked tanker | detector_v4, spill | 5 checks in a row |
| Tanker moved during unloading | A parked tanker stays still | detector_v4 | 10 s |
| No extinguisher near the tanker | Extinguisher near a parked tanker | detector_v4 | 30 s |
| No attendant near the tanker | Someone near a parked tanker | detector_v4 | 30 s |
| Tanker not coned off | Cones or barriers on 2 sides of a parked tanker | detector_v4, site | 30 s |
| No vest near the tanker | Everyone near a parked tanker wears a vest | detector_v4, ppe | 10 s |

- **Unloading** is assumed while one tanker has stayed parked for 30 s; the tanker rules only apply then. The hse_ml
  step classifier is not used (top-1 accuracy 0.46).
- Smoking: each person over 80 px tall is cropped and enlarged before the smoking model looks at it, because that
  model was trained on close-ups.
- The state carries across live clips, so a 30 s rule also works on 30 s clips. A clip is kept if it has an SOP event,
  even with nobody in it (a fire in an empty forecourt).
- A missing model only switches off the rules that need it.
- **Speed:** one check runs six models (detector_v4 alone is about 1.1 s) and takes 2 to 2.5 s on a laptop CPU
  (Intel i7-8850H), so a live stream gets a check about every 2.5 s and a 2-minute upload takes about 5 minutes more.
  "3 checks in a row" then means about 7 s. For real use, run the service on a machine with an NVIDIA GPU.

Accuracy (AP50 on each model's own validation split, from the hse_ml registry): tanker 0.97, person 0.93, extinguisher
0.93 (detector_v4, GSO val; 0.77 to 0.92 on varied web photos); vest 0.95, no vest 0.76; cone 0.75, **barrier 0.50**;
smoke 0.85, fire 0.75; spill 0.88 and smoking 0.91 to 0.98 look high only because their validation data is synthetic
renders and close-ups. Expect less on real CCTV. Every event is for a person to review.

### Installing the SOP models

The models are not in git (`models/` is ignored). Get the hse_ml folder from the devserver, then, inside the venv:

```bash
pip install onnx onnxslim
python -m station.export_sop "/path/to/hse_ml/registry"   # from vision-service/; writes models/sop/<name>.onnx and prints their SHA-256
```

`station/export_sop.py` checks each `.pt` against the SHA-256 in the hse_ml registry before opening it (a `.pt` file is a
Python pickle and can run code). The service loads only the ONNX files and refuses one whose SHA-256 differs from the
value pinned in `station/sop.py` `MODELS`. The models stay in `models/sop/` (git-ignored), outside the package. After a retrain: export again and pin the new values.

**Licence:** detector_v4 and the site model learned from GSO-Net, which is **CC BY-NC 4.0 (non-commercial)**; the
site model's ROADWork data has a licence conflict; all the models are Ultralytics YOLO (AGPL-3.0). Fine for a
prototype; check with the company before selling or hosting it. Details: hse_ml `datasets/LICENSES.md`.

## Live cameras

Connect a camera in **Camera setup → Camera details → Live picture from** and save. The web app asks this service to
analyse that stream:

- A reader keeps only the newest frame, so analysis never falls behind the camera. Each stream is decoded by its own
  `ffmpeg` process (RTSP over TCP, 10 frames a second), so a camera sending broken video cannot crash the service.
- **Check rate (FR-A2):** each camera has its own number of frames checked a second for people and objects (1 to 5,
  set in Camera setup; default 3, `VISION_LIVE_FPS` for a stream started without one). Gear is checked once a second
  and the SOP rules (station pack) at most `VISION_SOP_LIVE_FPS` a second, never more often than the camera's rate. Higher finds things
  sooner but costs CPU: a laptop manages about one camera at 3, or one or two at 1. The Live tab shows the rate set and
  the rate reached; a lower reached rate means the machine is too slow for it.
- The annotated picture is shown on the Cameras → Live tab, about 1 s behind the camera.
- Every 30 s (`VISION_SEGMENT_SECONDS`) the footage so far becomes a clip. The web app imports it, runs the rules, and
  **keeps it only if it produced events**: those clips are the evidence. Quiet clips are deleted, so disk use stays
  small.
- Clips are timed by the real clock, so they play at true speed however many frames a second the machine manages.
- **Event evidence (FR-B4):** for each event the web app asks `POST /evidence` for a clip from 10 s before to 10 s
  after it and a key frame with the finding boxed (`evidence.py`). They are cut from the stored clip or upload, so a
  clip is 10 to 20 s, and written to `<video dir>/events/`.
- **Offline (FR-B5):** if the web app cannot be reached, a finished clip is kept with a `pending.json` beside it and
  sent again every 30 s, oldest first (`outbox.py`). Pending clips survive a restart; after 7 days they are deleted so
  the disk cannot fill. The Live tab shows how many are waiting.
- Running streams are saved to `streams.json` and restart with the service; a lost camera connection is retried every 5 s.
- **Connection log (FR-A3):** every time a camera stops sending pictures is written to `outages.jsonl` when it comes
  back (start, end, seconds, reason; `outages.py`), on this machine so nothing is missed while the web app is down.
  `GET /streams/{id}/outages` reads it; the Live tab shows it under each camera.
  The file holds DVR passwords, so it is git-ignored. Keep it on the analysis machine only. The web app never sends
  the password to a browser.

**Speed:** on a laptop CPU (Intel i7, 2018) one or two cameras work; four make every check slow. For more, use a
machine with an NVIDIA GPU.

### Cameras of one area (multi-camera, doc 08)

Cameras sent with the same `area` (the *Area* field in Camera setup) recognise the same person by appearance
(`areas.py`, `reid.py`): the live picture names them the same on every camera of the area, e.g. "P3 - also CAM 03", and each clip's `result.json` has `people`,
with the best crop of each of its people from the area's other cameras (`person-<n>-<k>.jpg` in the clip folder).
The Re-ID model (reid-vit-tiny, Apache-2.0, ONNX, 22 MB) is downloaded on first use, pinned by revision and SHA-256.
Embeddings stay in memory for `VISION_LINK_WINDOW_S` and are never written. Linking adds evidence only: it does not
change events. A camera with no area is not linked and costs nothing extra.

## AI description of events (optional, FR-C1)

With a local vision-language model (VLM) served by [Ollama](https://ollama.com), the service writes one or two plain
sentences about each event's key frame (`vlm.py`), for example "A person without a vest stands next to the tanker's
rear valve." The triage console and Recorded analysis show it as **AI description**, marked as AI-written, beside the
rule's own description. It is a reviewer's aid only: the rules decide what is an event. Off unless both variables
below are set; nothing leaves the machine.

1. Install Ollama (`brew install ollama` on macOS, or the installer from ollama.com) and start it: `ollama serve`.
2. Pull a small model: `ollama pull moondream` (about 1.7 GB). `llava` (about 4.7 GB) describes more but is slower.
3. Start this service with:

   ```bash
   export VISION_VLM_URL=http://127.0.0.1:11434
   export VISION_VLM_MODEL=moondream
   ```

How it runs: after an event's key frame and clip are written, the evidence worker sends the frame with the rule name
and what was detected to Ollama's `/api/generate` and saves the answer as `<video dir>/events/<name>.txt`. Evidence
is made one event at a time, so the description comes last and never holds up clips.

**CPU time:** `moondream` takes roughly 5 to 20 s per event on a recent laptop CPU (Apple M-series is faster), `llava`
30 to 60 s; a GPU makes either near-instant. A busy live camera can raise many events, so on a CPU-only machine
prefer `moondream`, or leave this off. If Ollama is down, slow (over `VISION_VLM_TIMEOUT`) or answers with an error,
the event simply has no AI description; the failure is logged and evidence is unaffected.

## Connecting cameras

Two sources, both RTSP:

### Finding cameras (ONVIF, FR-A1)

**Find cameras on this network** (Camera setup → DVR / NVR) asks `GET /discover`: this service sends one WS-Discovery
probe (UDP multicast to 239.255.255.250:3702, ONVIF NetworkVideoTransmitter) and lists what answers within about 3 s:
IP address, ONVIF service addresses, and the name and model the device reports (`discover.py`, standard library
only). Picking one fills in the IP address; the RTSP port, channel and password are still entered by hand.

- Only devices with ONVIF switched on answer (on Hikvision: Configuration → Network → Advanced → Integration Protocol).
  An empty list does not mean there is no camera; type the IP address instead.
- The probe goes out on this computer's default network only, and does not cross routers.
- **macOS 15:** allow the app running this service (VS Code or Terminal) under System Settings → Privacy & Security →
  Local Network. Without it the probe fails ("Could not search the network") or finds nothing.

### DVR / NVR channel (site CCTV)

The DVR keeps recording as before; this service reads a copy of the picture over the network.

1. Put the analysis computer on the same network as the DVR/NVR (a cable to the same router or switch). On macOS 15,
   allow the app that runs this service (VS Code or Terminal) under System Settings → Privacy & Security → Local
   Network, or every `192.168.x.x` address answers "No route to host".
2. On the DVR, make a user that can only view.
3. In Camera setup pick **DVR / NVR** and enter the IP address, RTSP port (554), channel, user name and password.
   **Main** stream is clearer (1080p) but heavier; **Sub** is lighter. **Test connection**, then **Save camera**.

The address made is Hikvision's: `rtsp://user:password@IP:554/Streaming/Channels/101` (channel 1 main; `102` sub,
`201` channel 2 main, …). Find which channels exist with Test connection: a channel without a camera fails.

### OBS (recorded clips, demos)

OBS sends a stream but does not serve one, so [MediaMTX](https://github.com/bluenviron/mediamtx) sits in between: OBS
pushes to it over RTMP and this service reads it back over RTSP.

1. Start MediaMTX with its config: `mediamtx /usr/local/etc/mediamtx/mediamtx.yml` (macOS: `brew install mediamtx`).
   Without the config file it has no paths and refuses OBS ("path 'live' is not configured").
2. In OBS: **Settings → Stream**, Service **Custom…**, Server `rtmp://127.0.0.1:1935`, Stream Key `live`. Add a
   **Media Source** with **Loop** ticked for a clip, press **Cmd+F** (Fit to screen), then **Start Streaming**.
3. In Camera setup pick **OBS**, stream key `live`, **Test connection**, **Save camera**.

Use a different stream key per OBS camera (`live`, `bay2`, …).

## Requirements

- Python 3.12
- `ffmpeg` on the PATH
- About 2 GB of disk for PyTorch (CPU build)

## Set up and run

```bash
cd vision-service
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install torch==2.15.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8001 --timeout-graceful-shutdown 3
```

`--timeout-graceful-shutdown`: an open live view (MJPEG) otherwise keeps a stopped service running forever, and a
second copy started next to it analyses every camera twice.

Quick checks, inside the venv: `python test_discover.py`, `python test_objects.py` and `python test_packs.py` (or
`pytest`). `test_packs.py` runs a 2 s test clip with the pack off and on; the station half is skipped without the SOP
models.

The model weights (`yolo11s.pt`, about 20 MB, and the gear model, 45 MB) download on the first job. Check it is up with
`http://127.0.0.1:8001/health`.

## Settings

| Variable | Default | Where |
|---|---|---|
| `VISION_MODEL` | `yolo11s.pt` | this service. `yolo11m.pt` is more accurate and about 2× slower on CPU |
| `VISION_PPE_MODEL` | `models/ppe.onnx` | this service: where the gear model is kept |
| `VISION_SEGMENT_SECONDS` | `30` | this service: length of each live clip |
| `VISION_LIVE_FPS` | `3` | this service: frames checked a second on a live stream started without a camera rate (FR-A2) |
| `VISION_REID_MODEL` | `models/reid.onnx` | this service: where the Re-ID model for linking cameras is kept |
| `VISION_LINK_MATCH` | `0.85` | linking: similarity from which two sightings are the same person (calibrate per site) |
| `VISION_LINK_MARGIN` | `0.05` | linking: how much the best person must beat the next; less is "unsure", not linked |
| `VISION_LINK_WINDOW_S` | `300` | linking: seconds a sighting is remembered |
| `VISION_STATION` | on | station pack: `off` runs the core without it |
| `VISION_SOP_MODELS` | `models/sop` | station pack: where the SOP ONNX models are kept |
| `VISION_SOP_FPS` | `1` | station pack: SOP checks per second of an uploaded video |
| `VISION_SOP_LIVE_FPS` | `1` | station pack: SOP checks per second on a live stream, at most (see SOP speed) |
| `VISION_STREAMS_FILE` | `streams.json` | this service: where running live streams are saved |
| `VISION_OUTAGES_FILE` | `outages.jsonl` | this service: camera connection log |
| `VISION_VLM_URL` | unset (off) | this service: Ollama server for AI descriptions, e.g. `http://127.0.0.1:11434` |
| `VISION_VLM_MODEL` | unset (off) | this service: Ollama model for AI descriptions, e.g. `moondream` or `llava` |
| `VISION_VLM_TIMEOUT` | `120` | this service: seconds to wait for one AI description before giving up |
| `VISION_SERVICE_URL` | `http://127.0.0.1:8001` | the web app, if the service runs elsewhere |
| `CAMERA_APP_URL` | the address the upload came in on | the web app: where this service can reach it for the callback, if different |
| `CAMERA_DATA_DIR` | `web/data` | the web app: database and uploads. Both processes must see the same paths |

## Limits

- Clips up to 2 minutes and 300 MB (set in `web/lib/camera/constants.ts`).
- One job at a time; further uploads wait in a queue.
- Jobs are kept in memory. If the service restarts, a video that was processing is marked failed and can be uploaded again.

## Licence

Ultralytics YOLO and the safetyvision gear model are both AGPL-3.0, and some SOP models (station pack) learned from non-commercial
data (see [Installing the SOP models](#installing-the-sop-models)). Check the licence terms with the company before
using it in a commercial product.
