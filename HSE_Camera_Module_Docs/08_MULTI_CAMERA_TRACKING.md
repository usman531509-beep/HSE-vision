# 08 — Multi-Camera Tracking (cameras in one area share who they see)

Status: phase 1 built (2026-12-10). Phases 2 and 3 are plans.

## The problem

A big room or a restricted area often has several cameras. Today each camera works alone:

- "person 3" is a number inside one 30-second clip of one camera. The same worker is "person 3" on CAM 01 and
  "person 7" on CAM 02, and the system does not know they are one person.
- If CAM 01 sees a worker from behind (no face, helmet unclear) and CAM 02 sees the same worker from the front, the
  reviewer has no way to see that second view from the event.

Goal: cameras that watch the same area recognise the same person, and an event on one camera shows how that person
looked on the other cameras at about the same time.

## How multi-camera tracking works (in plain terms)

The field is called **multi-target multi-camera tracking (MTMC)**. Almost every working system, including the AI City
Challenge winners, does it in two steps:

1. **Track within each camera.** We already do this: YOLO finds people, ByteTrack follows each one from frame to frame
   and gives a *tracklet* (one person's boxes on one camera).
2. **Link tracklets across cameras.** A *re-identification (Re-ID)* model turns a person crop into an *embedding*:
   512 numbers that describe appearance (clothes, colours, build, carried items). Two crops of the same person give
   embeddings that point the same way (high cosine similarity); different people point apart. Tracklets from different
   cameras whose embeddings match, and whose times fit, are the same person.

Rules that every good system adds on top of the embedding match:

| Rule | Why |
|---|---|
| Only link cameras that can see the same people (same area) | Cuts wrong matches with people elsewhere in the factory |
| Only link people seen within a few minutes of each other | A worker seen yesterday is not "the same person" for safety |
| Two people visible at the same moment on the **same** camera are never one person | A hard physical constraint (ReidTrack: one tracklet per camera per identity) |
| Ignore tiny or unsure crops | Small crops are blur; their embeddings are noise |
| Average several crops per tracklet, not one | One crop can be a bad angle; the average is stable |
| Link only when the best match is clearly better than the second best | Identical uniforms make several people look alike; when unsure, do not link |

Systems with **overlapping** cameras can also map each camera onto a floor plan (a *homography* per camera, from four
marked floor points) and match people by position: two cameras that see someone at the same floor spot at the same
second are seeing the same person. This is very reliable where views overlap, but needs a calibration step per camera
(see phase 3).

## Ways to tell *who* someone is

| Way | What it gives | Cost and risk |
|---|---|---|
| Re-ID (appearance) | "Same person as on CAM 02", not a name | No enrolment, no stored biometrics. Weak when everyone wears the same uniform |
| Face recognition | A name | Needs every worker's photo enrolled. A biometric system: legal basis, consent and company policy first. Faces are often not visible on CCTV at height or under helmets |
| ID card / RFID at the door | A name at the door, joined to the camera event by time | Hardware at entrances; very reliable; common in factories |
| Numbered vests, department colours | A department or a number | Cheap; needs a small trained model or colour rules |

Phase 1 uses Re-ID only. A name, if the business wants one, should come from door access records (phase 3), not from
faces.

## Model choice

| Model | Licence of weights | Training data | Format | Verdict |
|---|---|---|---|---|
| **reid-vit-tiny** (obendidi, Hugging Face) | Apache-2.0 | MEVID, SA-V, Open Images, COCO (all CC BY). Card says it did **not** use Market-1501, MSMT17, DukeMTMC | ONNX, 22 MB, 512-d, fixed batch 8 | **Chosen** |
| OSNet / OSNet-AIN (torchreid) | MIT code, but trained on MSMT17 or Market-1501 | Research-only datasets | ONNX exports exist | Not for a product: dataset terms |
| Intel person-reidentification-retail-0288 | Apache-2.0 (Open Model Zoo) | Intel's own data | OpenVINO IR (ONNX not officially downloadable) | Fallback if we move to OpenVINO |
| Face models (InsightFace, ArcFace) | Mostly non-commercial weights | Celebrity datasets | ONNX | Not used (see above) |

reid-vit-tiny is pinned to revision `a8b6bfc…` and checked by SHA-256 (`vision-service/reid.py`), like the gear
model. ONNX only: no pickle is ever loaded.

### Measured on our sample clips (CPU laptop)

Embeddings every 12th frame, averaged per tracklet half, compared half against half:

| Clip | Same person (half vs half) | Different people, highest | Note |
|---|---|---|---|
| aisle-b | 0.85 – 0.95 | 0.81 | Different clothes: separable |
| assembly-2 | 0.90 – 0.96 | 0.97* | *Likely one worker split into two tracks by ByteTrack |
| stitching-1 | 0.87 – 0.99 | 0.89 | Same uniform: overlaps with "same person" |

What this means:

- Same person ≈ 0.85 and up. Different clothes ≈ 0.80 and down.
- **Identical uniforms overlap.** Appearance alone cannot always tell two uniformed workers apart. The margin rule
  (best must beat second best by 0.05) makes the system refuse to link rather than link wrongly. Expect fewer links
  in uniformed areas, and calibrate on site footage.
- One embedding batch costs about 0.2 s on a laptop CPU. One shared worker serves every camera, about once a second
  per camera, so analysis never waits on it.
  A tracklet with 12 embeddings is embedded again only every 5 s: with two demo cameras this took the laptop from
  0.1–0.2 to 0.6 frames a second.
- "On one screen together" means in the same analysed frame, not within a time: on a busy machine frames come seconds
  apart. If two tracklets of one camera still end up with one person (each joined while the other was out of view),
  the one matching the person's other sightings best keeps it and the other starts as a new person.

### End-to-end check with two simulated cameras

The same clip as two cameras: the original, and a mirrored and brightened copy (a stand-in for a second angle; a real
second angle is harder). The linker ran with the real model; a link counts as right when the two boxes sit at mirrored
positions at the same moment.

| Clip | Linked moments right | Wrong | Tracklets linked across cameras |
|---|---|---|---|
| aisle-b | 72 | 0 | 3 of 3 |
| assembly-2 | 191 | 0 | 4 of 5 |
| stitching-1 (uniforms) | 156 | 1 | 4 of 5 |

Through the live service (two RTSP streams via MediaMTX, area "Test Hall"), every person in each clip was linked to
the other camera, the live picture showed "person 1 - no helmet, also CAM2", and each clip held the other camera's
crops.

Defaults (`vision-service/areas.py`, overridable by environment variable): `VISION_LINK_MATCH=0.85`,
`VISION_LINK_MARGIN=0.05`, `VISION_LINK_WINDOW_S=300`.

## Phase 1: what was built

```
 CAM 01 stream ─┐  every second: frame + person boxes
 CAM 02 stream ─┼──────────────────────────────►  Linker (one per vision service, areas.py)
 CAM 03 stream ─┘                                   │ crops → reid.py embeddings (batched across cameras)
                                                    │ per tracklet: last 12 embeddings, best crop
                                                    │ per area: people (#1, #2…), each a set of tracklets
                                                    ▼
 30 s clip of CAM 01 finishes ──► result.json "people": track 3 = #12, also seen on CAM 02 at 14:02:11 (crop saved)
                                                    ▼
 Web app: event "Helmet not seen on person-3" ──► "Seen on other cameras": CAM 02 crop, time
```

- **Area = link group.** Cameras whose *Area* field (Camera setup) is the same text are linked. A camera with no area
  is not linked and costs nothing extra.
- **Live only.** Uploads are one camera with an unknown real time, so they are not linked.
- **Live picture.** A person the area knows gets the area's name, the same on every camera of the area (P3), and the
  cameras that saw them too: "P3 - no helmet, also CAM 03". The Safety gear list under the picture uses the same name.
  People too small to describe keep the camera's own number ("person 12").
- **Evidence.** Each live clip carries, for each of its people, the best crop from every *other* camera that saw the
  same person in the link window. The crops live in the clip's folder and go when the clip goes.
- **Event detail** (Recorded analysis and Triage) shows "Seen on other cameras" with those crops, camera and time.
- **Events are not changed.** Linking adds evidence for the reviewer; it does not cancel or merge events. A wrong link
  must never hide a real violation.
- **Privacy.** Embeddings stay in the vision service's memory and are forgotten after the link window. They are never
  written to the database or disk. Only the crops (pictures the cameras already recorded) are kept, with the event clip.

## Phase 2: use the links in the rules (after measuring phase 1)

Only after reviewers have confirmed on site footage that links are right often enough:

1. **Gear across cameras.** Pool gear votes per linked person across cameras: "no helmet" seen from behind on CAM 01
   but "helmet" clearly from the front on CAM 02 becomes one verdict. Run it in shadow mode first (FR-C4) and compare.
2. **One event per person per area.** The same person missing a helmet on three cameras is one event with three views,
   not three events (extends FR-C2 merge to key on the linked person instead of the camera).
3. **Area occupancy.** "4 people in the restricted area" counted once, not once per camera.

## Phase 3: options that need site work or decisions

- **Floor-plan calibration** for overlapping cameras: mark four floor points per camera, compute a homography, and add
  position agreement to the match score. Much stronger than appearance in uniformed areas.
- **Door access records**: join card swipes at a restricted-area door to the first camera that sees the person after
  the swipe, to put a name on the event. Needs the access-control system's export or API.
- **Face recognition**: only with a written legal basis and worker consent. Not planned.
- **GPU**: for more than a few cameras the detector, gear model and Re-ID model together need an NVIDIA GPU.

## Testing

- Unit tests: `vision-service/test_areas.py` (linking rules with made-up embeddings), `web/lib/camera/people.test.ts`.
- With cameras: put two cameras (or two phones through OBS) in the same area name, walk past both, and check the live
  label and the event's "Seen on other cameras" crops.
- Before trusting it on a site: review 50+ linked events and count wrong links; tune `VISION_LINK_MATCH` and
  `VISION_LINK_MARGIN` per site.

## Sources

- ReidTrack, re-ID-only multi-camera tracking (CVPRW 2023):
  https://openaccess.thecvf.com/content/CVPR2023W/AICity/papers/Specker_ReidTrack_Reid-Only_Multi-Target_Multi-Camera_Tracking_CVPRW_2023_paper.pdf
- Overlap Suppression Clustering for offline multi-camera people tracking (CVPRW 2024):
  https://openaccess.thecvf.com/content/CVPR2024W/AICity/papers/Yoshida_Overlap_Suppression_Clustering__for_Offline_Multi-Camera_People_Tracking_CVPRW_2024_paper.pdf
- Indoor multi-camera tracking with overlapping views: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9325266/
- reid-vit-tiny model card: https://huggingface.co/obendidi/reid-vit-tiny-ONNX
- OSNet ONNX and its MSMT17 licence caveat: https://huggingface.co/mprib/osnet-ain-x1-0-msmt17-onnx
