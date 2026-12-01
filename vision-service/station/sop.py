"""Petrol-station SOP step: checks fuel-tanker unloading and site safety on sampled frames.

Models: the team's YOLO26 specialist ensemble (hse_ml v1.0.0, 2026-11-27), exported to ONNX (see README, "Station pack").
Rules: hse_ml configs/sop_rules.yaml (PROPOSED, not the official station SOP), video mode of export/sop_pipeline/fast.py.
Each rule is checked on every sample; a rule that is broken for its minimum time becomes one event. The state (is a
tanker unloading, how long has a rule been broken) carries across live clips, so a 30 s rule works on 30 s clips.

Event names are the web app's event types (web/lib/camera/types.ts); keep the two lists in step.
"""
from __future__ import annotations

import hashlib
import logging
import os
import threading
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

log = logging.getLogger("vision")

# models/sop/ of the vision service (not inside this package), so the git-ignored model folder stays where it was.
MODEL_DIR = Path(os.environ.get("VISION_SOP_MODELS", Path(__file__).resolve().parent.parent / "models" / "sop"))


@dataclass(frozen=True)
class Spec:
    imgsz: int
    min_conf: float                       # boxes below this are not returned at all
    classes: dict[int, tuple[str, float]]  # model class index -> (our class, threshold used by the rules)
    sha256: str                           # of the ONNX export, so a changed file is refused


# Thresholds: best-F1 on each model's own validation split (hse_ml registry/models.yaml).
# SHA-256: the exports made by station/export_sop.py on 2026-11-30 (ultralytics 8.4.219, torch 2.2.2, onnx 1.23.2). Another
# export gives other bytes, so share these files rather than re-exporting, or pin the new values.
# detector_v4 replaces detector_v3; the step classifier (top-1 0.46) is not used: unloading is judged from a parked tanker.
MODELS = {
    "detector_v4": Spec(960, 0.10, {0: ("tanker", 0.372), 1: ("person", 0.407), 2: ("extinguisher", 0.402)},
         "b111385fdf416ada48884da6045b839833b1d5b42708d753c480f7bf8b336642"),
    "ppe": Spec(960, 0.15, {1: ("vest", 0.358), 2: ("no_vest", 0.512)},
         "1dfc4e826fabb840fd5b1814da60527f392cd72d37bf06d3e5bcf28dc05288de"),
    "site": Spec(640, 0.15, {0: ("cone", 0.324), 1: ("barrier", 0.283)},
         "f46045969988f4fb9a3272726072c85190801e778c2ad367772b803dec6c64f4"),
    "fire": Spec(640, 0.15, {0: ("smoke", 0.342), 1: ("fire", 0.26)},
         "e698da77338db79c20e34bfd34f58fb5e4bfa0f9c79a29c21f7845449b2910a9"),
    "spill": Spec(640, 0.10, {0: ("spill", 0.454)},
         "881e861cd242fb205c2fdcbbfc03a0a73f3ad5a283a748885b0f7494f1aeb2f6"),
    "smoking": Spec(640, 0.10, {0: ("cigarette", 0.276), 1: ("smoking_person", 0.594)},
         "b8fd686d79a50a1fbdced50df12c7469d42292eaa690cc521a40335d89ea6506"),
}

# Rule -> (classes it needs, minimum seconds broken, minimum samples broken). From sop_rules.yaml.
# S1 (yellow bay) and S7 (grounding clamp) have no model and are left out.
RULES = {
    "tanker_moved": ({"tanker"}, 10, 1),                               # S2
    "no_extinguisher": ({"tanker", "extinguisher"}, 30, 1),            # S3
    "no_attendant": ({"tanker", "person"}, 30, 1),                     # S4
    "no_cones": ({"tanker", "cone", "barrier"}, 30, 1),                # S5
    "no_vest": ({"tanker", "person", "vest", "no_vest"}, 10, 1),       # S6
    "fire_smoke": ({"fire", "smoke"}, 0, 3),                           # S8
    "smoking": ({"person", "cigarette", "smoking_person"}, 0, 2),      # S9a
    "spill": ({"tanker", "spill"}, 0, 5),                              # S9b
}

TANKER_RULES = {rule for rule, (needs, _, _) in RULES.items() if "tanker" in needs}

NEAR_K = 1.0              # "near the tanker": box centre within this many tanker widths of the tanker box
SPILL_NEAR_K = 1.5
MIN_SIDES = 2             # S5: sides of the tanker with a cone or barrier
MOVE_FRAC = 0.05          # S2: tanker centre moved more than this share of its width ...
MOVE_WINDOW_S = 20        # ... within this many seconds
# Unloading is assumed while one tanker stays parked. hse_ml uses 60 s at an assumed 1 fps; 30 s of real time suits
# short clips and still rules out a tanker driving through.
PARK_WINDOW_S = 30
PARK_MOVE_FRAC = 0.05
DEPART_FRAC = 0.5         # parked tanker displaced by half its width: it has left, the session ends
TANKER_GRACE_S = 5        # tanker not seen for longer than this ends the session (hidden by a person, a missed frame)
SPILL_BASELINE = 10       # S9b: a spill already there in the first samples of a session is a stain, not a new spill
# Smoking at CCTV distance: the model was trained on close-ups, so each person is cropped and enlarged first.
CROP = {"pad": 0.2, "size": 640, "max_persons": 6, "min_px": 80, "cig_conf": 0.85}

COLORS = {"tanker": (0, 165, 255), "extinguisher": (0, 0, 255), "cone": (0, 140, 255), "barrier": (0, 255, 255),
          "vest": (255, 255, 0), "no_vest": (255, 0, 255), "fire": (0, 0, 220), "smoke": (170, 170, 170),
          "spill": (255, 120, 0), "cigarette": (0, 255, 160), "smoking_person": (0, 80, 255)}


@dataclass
class Det:
    name: str
    box: tuple[float, float, float, float]   # x1 y1 x2 y2, pixels
    conf: float


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class Ensemble:
    """The loaded models. Missing or changed files are skipped; the rules that need them are not checked."""

    def __init__(self) -> None:
        from ultralytics import YOLO

        self.models: list[tuple[str, object, Spec]] = []
        self.lock = threading.Lock()   # one predictor per model, shared by the upload worker and every live stream
        for name, spec in MODELS.items():
            path = MODEL_DIR / f"{name}.onnx"
            if not path.is_file():
                log.warning("SOP model %s missing at %s; its rules are not checked", name, path)
                continue
            digest = _sha256(path)
            if spec.sha256 and digest != spec.sha256:
                log.error("SOP model %s refused: SHA-256 %s does not match the pinned export", name, digest)
                continue
            self.models.append((name, YOLO(str(path), task="detect"), spec))
        self.classes = {c for _, _, s in self.models for c, _ in s.classes.values()}
        self.checked = [rule for rule, (needs, _, _) in RULES.items() if needs <= self.classes]

    def _predict(self, model, spec: Spec, img) -> list[Det]:
        r = model.predict(img, imgsz=spec.imgsz, conf=spec.min_conf, iou=0.6, verbose=False)[0]
        out = []
        for (x1, y1, x2, y2), cls, conf in zip(r.boxes.xyxy.tolist(), r.boxes.cls.int().tolist(), r.boxes.conf.tolist()):
            mapped = spec.classes.get(cls)
            if mapped and conf >= mapped[1]:
                out.append(Det(mapped[0], (x1, y1, x2, y2), conf))
        return out

    def detect(self, img) -> list[Det]:
        """Every model on one frame; only boxes at or above their class threshold."""
        with self.lock:
            dets = [d for _, m, s in self.models for d in self._predict(m, s, img)]
            smoking = next(((m, s) for n, m, s in self.models if n == "smoking"), None)
            if smoking:
                dets += self._smoking_crops(img, dets, *smoking)
        return dets

    def _smoking_crops(self, img, dets: list[Det], model, spec: Spec) -> list[Det]:
        """hse_ml smoking_crop_pass: the smoking model on each enlarged person. A cigarette needs a stricter confidence,
        and a smoking person only counts with such a cigarette in the same crop."""
        H, W = img.shape[:2]
        people = sorted((d for d in dets if d.name == "person" and d.box[3] - d.box[1] >= CROP["min_px"]),
                        key=lambda d: -(d.box[2] - d.box[0]) * (d.box[3] - d.box[1]))[: CROP["max_persons"]]
        out = []
        for p in people:
            x1, y1, x2, y2 = p.box
            pw, ph = CROP["pad"] * (x2 - x1), CROP["pad"] * (y2 - y1)
            x0, y0, x3, y3 = int(max(0, x1 - pw)), int(max(0, y1 - ph)), int(min(W, x2 + pw)), int(min(H, y2 + ph))
            crop = img[y0:y3, x0:x3]
            scale = CROP["size"] / max(crop.shape[:2])
            crop = cv2.resize(crop, (max(1, round(crop.shape[1] * scale)), max(1, round(crop.shape[0] * scale))),
                              interpolation=cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA)
            found = [d for d in self._predict(model, spec, crop) if d.name != "cigarette" or d.conf >= CROP["cig_conf"]]
            if not any(d.name == "cigarette" for d in found):
                continue
            for d in found:
                bx = d.box
                out.append(Det(d.name, (bx[0] / scale + x0, bx[1] / scale + y0, bx[2] / scale + x0, bx[3] / scale + y0), d.conf))
        return out


_ensemble: Ensemble | None = None
_ensemble_lock = threading.Lock()


def load() -> Ensemble | None:
    """The shared ensemble, or None when no SOP model is installed (videos are then analysed without SOP checks)."""
    global _ensemble
    with _ensemble_lock:
        if _ensemble is None:
            try:
                _ensemble = Ensemble()
            except Exception:
                log.exception("SOP models could not be loaded")
                return None
        return _ensemble if _ensemble.models else None


# ---------- geometry (hse_ml core.py / fast.py) ----------
def _centre(b):
    return (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def _width(b):
    return b[2] - b[0]


def _area(b):
    return (b[2] - b[0]) * (b[3] - b[1])


def _near(b, tank, k=NEAR_K) -> bool:
    """Box centre within k tanker widths of the tanker box's edge (0 when inside it)."""
    cx, cy = _centre(b)
    dx, dy = max(tank[0] - cx, 0, cx - tank[2]), max(tank[1] - cy, 0, cy - tank[3])
    return float(np.hypot(dx, dy)) <= k * _width(tank)


def _side(b, tank) -> str:
    (cx, cy), (tx, ty) = _centre(b), _centre(tank)
    dx, dy = (cx - tx) / max(_width(tank) / 2, 1), (cy - ty) / max((tank[3] - tank[1]) / 2, 1)
    return ("right" if dx > 0 else "left") if abs(dx) >= abs(dy) else ("front" if dy > 0 else "back")


def _inside(b, p) -> bool:
    cx, cy = _centre(b)
    return p[0] <= cx <= p[2] and p[1] <= cy <= p[3]


def _quality(img) -> tuple[bool, bool]:
    """(greyscale, dark): a wet patch cannot be told from a shadow on such frames."""
    sm = cv2.resize(img, (160, 120), interpolation=cv2.INTER_AREA).astype(np.int16)
    chroma = float(np.mean(np.abs(sm[..., 0] - sm[..., 1])) + np.mean(np.abs(sm[..., 1] - sm[..., 2])))
    return chroma < 6.0, float(sm.mean()) < 40.0


# ---------- per-stream state ----------
@dataclass
class _Run:
    start: float
    samples: int = 0
    confs: list[float] = field(default_factory=list)
    fired: bool = False


class Observer:
    """Checks the rules on each sample of one video or stream and reports each broken rule once, when confirmed."""

    def __init__(self, ensemble: Ensemble) -> None:
        self.ens = ensemble
        self.history: list[tuple[float, float, float, float]] = []  # (t, cx, cy, width) of the main tanker
        self.park: tuple[float, float, float] | None = None          # parked tanker (cx, cy, width) while unloading
        self.park_box = None
        self.park_seen = 0.0
        self.session_samples = 0
        self.spill_baseline = False
        self.runs: dict[str, _Run] = {}
        self.latest: list[Det] = []
        self.tanker_checked = False   # whether the tanker rules could be judged on the last sample
        self.last_t = 0.0

    def _unloading(self, t: float, tank) -> bool:
        """hse_ml heuristic: unloading while one tanker has stayed parked for PARK_WINDOW_S."""
        if tank is not None:
            cx, cy = _centre(tank)
            self.history.append((t, cx, cy, _width(tank)))
        self.history = [h for h in self.history if t - h[0] <= PARK_WINDOW_S]
        if self.park is not None:
            if tank is not None and np.hypot(_centre(tank)[0] - self.park[0], _centre(tank)[1] - self.park[1]) <= DEPART_FRAC * self.park[2]:
                self.park_seen, self.park_box = t, tank
            elif t - self.park_seen > TANKER_GRACE_S or tank is not None:
                self.park, self.park_box, self.session_samples, self.spill_baseline = None, None, 0, False
        if self.park is None and tank is not None and self.history and t - self.history[0][0] >= 0.8 * PARK_WINDOW_S:
            pts = np.array([[h[1], h[2]] for h in self.history])
            if float(np.max(np.linalg.norm(pts - np.median(pts, 0), axis=1))) < PARK_MOVE_FRAC * _width(tank):
                self.park, self.park_box, self.park_seen = (*_centre(tank), _width(tank)), tank, t
        return self.park is not None

    def _violations(self, t: float, img, dets: list[Det]) -> dict[str, Det]:
        """Rules broken on this sample -> the finding (for a missing item: the tanker it is missing from)."""
        by: dict[str, list[Det]] = {}
        for d in dets:
            by.setdefault(d.name, []).append(d)
        get = lambda name: by.get(name, [])
        tanks = get("tanker")
        main = max(tanks, key=lambda d: _area(d.box)) if tanks else None
        unloading = self._unloading(t, main.box if main else None)
        tank = self.park_box if unloading else None
        best = lambda ds: max(ds, key=lambda d: d.conf)
        out: dict[str, Det] = {}

        if get("fire") or get("smoke"):
            out["fire_smoke"] = best(get("fire") + get("smoke"))
        people = get("person") + get("smoking_person")
        # A cigarette counts inside a person box; the event points at that person.
        smokers = get("smoking_person") + [Det(p.name, p.box, c.conf) for c in get("cigarette") for p in people if _inside(c.box, p.box)]
        if smokers:
            out["smoking"] = best(smokers)
        # Tanker rules need the parked tanker in this very frame. While it is briefly hidden they are not judged, so a
        # 30 s run is paused rather than restarted.
        self.tanker_checked = not unloading or self.park_seen == t
        if not unloading or tank is None or main is None or self.park_seen != t:
            return out
        parked = Det("tanker", tank, main.conf)

        self.session_samples += 1
        if not any(_near(d.box, tank) for d in get("extinguisher")):
            out["no_extinguisher"] = parked
        near_people = [p for p in get("person") if _near(p.box, tank)]
        if not near_people:
            out["no_attendant"] = parked
        if len({_side(d.box, tank) for d in get("cone") + get("barrier") if _near(d.box, tank)}) < MIN_SIDES:
            out["no_cones"] = parked
        missing = []
        for p in near_people:
            vest = [d.conf for d in get("vest") if _inside(d.box, p.box)]
            bare = [d.conf for d in get("no_vest") if _inside(d.box, p.box)]
            if bare and max(bare) >= max(vest, default=0):
                missing.append(Det("person", p.box, max(bare)))
        if missing:
            out["no_vest"] = best(missing)
        recent = [h for h in self.history if t - h[0] <= MOVE_WINDOW_S]
        if recent and max(np.hypot(h[1] - recent[0][1], h[2] - recent[0][2]) for h in recent) > MOVE_FRAC * self.park[2]:
            out["tanker_moved"] = parked
        grey, dark = _quality(img)
        mid = (tank[1] + tank[3]) / 2
        spills = [d for d in get("spill") if _near(d.box, tank, SPILL_NEAR_K) and _centre(d.box)[1] >= mid]
        if spills and self.session_samples <= SPILL_BASELINE:
            self.spill_baseline = True
        if spills and not (grey or dark or self.spill_baseline):
            out["spill"] = best(spills)
        return out

    def observe(self, t: float, img) -> list[dict]:
        """Checks one frame at stream time t (seconds). Returns the events confirmed on it."""
        dets = self.ens.detect(img)
        self.latest, self.last_t = dets, t
        broken = {k: v for k, v in self._violations(t, img, dets).items() if k in self.ens.checked}
        events = []
        for rule in list(self.runs):
            # hse_ml events: a run ends on the first sample without the violation (unless that sample could not judge it).
            if rule not in broken and (self.tanker_checked or rule not in TANKER_RULES):
                del self.runs[rule]
        for rule, found in broken.items():
            run = self.runs.setdefault(rule, _Run(start=t))
            run.samples += 1
            run.confs.append(found.conf)
            _, min_s, min_n = RULES[rule]
            if not run.fired and t - run.start >= min_s and run.samples >= min_n:
                run.fired = True
                x1, y1, x2, y2 = found.box
                events.append({"type": rule, "confidence": round(float(np.mean(run.confs)), 2), "since_s": round(t - run.start, 1),
                               "box": [round(x1), round(y1), round(x2 - x1), round(y2 - y1)]})
        return events


    def snapshot(self) -> dict:
        """What the last check saw, for the live view's side panel: the detections, whether a tanker is unloading,
        and each rule's state (ok, broken so far, or idle while no tanker is parked)."""
        rules = []
        for rule in self.ens.checked:
            _, min_s, min_n = RULES[rule]
            run = self.runs.get(rule)
            if run:
                rules.append({"type": rule, "state": "broken", "since_s": round(self.last_t - run.start, 1), "need_s": min_s,
                              "samples": run.samples, "need_samples": min_n, "raised": run.fired})
            else:
                rules.append({"type": rule, "state": "idle" if rule in TANKER_RULES and self.park is None else "ok"})
        dets = sorted(self.latest, key=lambda d: -d.conf)
        return {"unloading": self.park is not None, "detections": [{"name": d.name, "conf": round(d.conf, 2)} for d in dets], "rules": rules}


def draw(view, dets: list[Det]) -> None:
    """Adds the SOP boxes (not people; those are drawn with their track numbers) to a live-view frame."""
    for d in dets:
        if d.name == "person":
            continue
        x1, y1, x2, y2 = (round(v) for v in d.box)
        col = COLORS.get(d.name, (255, 255, 255))
        cv2.rectangle(view, (x1, y1), (x2, y2), col, 2)
        cv2.putText(view, f"{d.name} {d.conf:.2f}", (x1 + 3, y1 + 16) if y1 < 20 else (x1, y1 - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5, col, 1, cv2.LINE_AA)
