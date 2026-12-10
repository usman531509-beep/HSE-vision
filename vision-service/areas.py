"""Cross-camera linking (HSE_Camera_Module_Docs/08_MULTI_CAMERA_TRACKING.md): cameras of the same area recognise the
same person by appearance (reid.py), so a clip can show how its people looked on the area's other cameras.

One Linker serves every stream. Streams offer their newest frame and person boxes about once a second; a worker
thread embeds the crops in batches across cameras and links each tracklet to an area person. Embeddings stay in
memory and are forgotten after LINK_WINDOW_S: nothing biometric is written anywhere. Linking adds evidence only; it
never changes what the rules decide (a wrong link must not hide a violation).
"""
from __future__ import annotations

import logging
import os
import threading
import time
import uuid
from collections import deque
from dataclasses import dataclass, field

import cv2
import numpy as np

import reid

log = logging.getLogger("vision")

MATCH = float(os.environ.get("VISION_LINK_MATCH", "0.85"))     # same person from here up (doc 08, measured)
MARGIN = float(os.environ.get("VISION_LINK_MARGIN", "0.05"))   # best must beat the next person by this: else unsure
KEEP = MATCH - 0.05             # a linked tracklet keeps its person down to here, so links do not flicker
LINK_WINDOW_S = float(os.environ.get("VISION_LINK_WINDOW_S", "300"))
MIN_SAMPLES = 3                 # embeddings a tracklet needs before it is linked: one crop can be a bad angle
BANK = 12                       # newest embeddings kept per tracklet
BUSY_S = 2.0                    # a person on screen this recently on a camera cannot also be another tracklet there
SETTLED_EVERY_S = 5.0           # a tracklet with a full bank is embedded again only this often: the model is the cost
OFFER_EVERY_S = 1.0
CROP_PAD = 0.08


def area_key(area: str) -> str:
    """Cameras whose area names match, ignoring case and spacing, are linked."""
    return " ".join(area.lower().split())


@dataclass
class Track:
    camera: str
    tid: int
    area: str
    bank: deque = field(default_factory=lambda: deque(maxlen=BANK))
    person: str | None = None
    last_seen: float = 0.0           # last frame it was in; every tracklet of one frame gets that frame's time
    last_embed: float = 0.0
    crop: bytes | None = None        # best JPEG crop so far, its score and when it was taken (epoch seconds)
    crop_score: float = 0.0
    crop_at: float = 0.0

    def mean(self) -> np.ndarray:
        return reid.unit(np.mean(self.bank, axis=0))


@dataclass
class Person:
    id: str
    label: int                       # #1, #2… per area, for the live picture
    area: str
    tracks: set = field(default_factory=set)   # (camera, tid)


@dataclass
class View:
    """How a person looked on another camera."""
    camera: str
    at: float
    jpeg: bytes


class Linker:
    def __init__(self, embedder) -> None:
        self.embedder = embedder
        self.lock = threading.Lock()
        self.tracks: dict[tuple[str, int], Track] = {}
        self.people: dict[str, Person] = {}
        self.labels: dict[str, int] = {}        # area -> last label given
        self.run = uuid.uuid4().hex[:6]         # person ids stay unique across service restarts
        self.count = 0
        self.pending: dict[str, tuple[str, object, list, float]] = {}
        self.wake = threading.Event()
        threading.Thread(target=self._work, daemon=True, name="linker").start()

    # Called from stream threads.
    def offer(self, camera: str, area: str, frame, boxes: list) -> None:
        """The camera's newest frame and person boxes; replaces an offer the worker has not reached yet."""
        if not area_key(area) or not boxes:
            return
        with self.lock:
            self.pending[camera] = (area_key(area), frame, boxes, time.time())
        self.wake.set()

    def person_of(self, camera: str, tid: int) -> Person | None:
        with self.lock:
            t = self.tracks.get((camera, tid))
            return self.people.get(t.person) if t and t.person else None

    def views(self, person_id: str, camera: str) -> list[View]:
        """The best crop of this person from every other camera, within the link window."""
        with self.lock:
            p = self.people.get(person_id)
            best: dict[str, Track] = {}
            for key in p.tracks if p else ():
                t = self.tracks.get(key)
                if t and t.camera != camera and t.crop and (t.camera not in best or t.crop_score > best[t.camera].crop_score):
                    best[t.camera] = t
            return [View(t.camera, t.crop_at, t.crop) for t in sorted(best.values(), key=lambda t: t.camera)]

    def also_on(self, camera: str, tid: int) -> list[str]:
        """Other cameras that saw this tracklet's person within the link window."""
        p = self.person_of(camera, tid)
        if not p:
            return []
        with self.lock:
            return sorted({key[0] for key in p.tracks if key[0] != camera})

    def forget(self, camera: str) -> None:
        """A stream stopped: its offer goes; its tracklets stay until they age out (the person was really seen)."""
        with self.lock:
            self.pending.pop(camera, None)

    # The worker.
    def _work(self) -> None:
        while True:
            self.wake.wait()
            self.wake.clear()
            with self.lock:
                offers, self.pending = self.pending, {}
            for camera, (area, frame, boxes, now) in offers.items():
                try:
                    with self.lock:
                        # Everyone in this frame is on screen together, embedded or not: marked first, so the rule
                        # "two people on one screen are never one" holds however slowly frames come.
                        self.seen(camera, [b[0] for b in boxes], now)
                        wanted = [b for b in boxes if self._wants_embedding(camera, b[0], now)]
                    vectors = self.embedder.embed(frame, wanted) if wanted else {}
                    crops = {b[0]: _crop_jpeg(frame, b) for b in wanted if b[0] in vectors}
                    scores = {b[0]: b[4] * b[5] for b in boxes}
                    with self.lock:
                        for tid, vec in vectors.items():
                            self.update(camera, area, tid, vec, now, crops.get(tid), scores[tid])
                        self.expire(now)
                except Exception:
                    log.exception("linking %s failed", camera)

    # Linking rules; call with self.lock held. Kept free of the model so tests can drive them.
    def seen(self, camera: str, tids: list[int], now: float) -> None:
        for tid in tids:
            if (t := self.tracks.get((camera, tid))) is not None:
                t.last_seen = now

    def _wants_embedding(self, camera: str, tid: int, now: float) -> bool:
        t = self.tracks.get((camera, tid))
        return t is None or len(t.bank) < BANK or now - t.last_embed >= SETTLED_EVERY_S

    def update(self, camera: str, area: str, tid: int, vec: np.ndarray, now: float, crop: bytes | None = None, score: float = 0.0) -> Track:
        key = (camera, tid)
        t = self.tracks.get(key)
        if t is None or t.area != area:
            t = self.tracks[key] = Track(camera, tid, area)
        t.bank.append(vec)
        t.last_seen = t.last_embed = now
        if crop and score >= t.crop_score:
            t.crop, t.crop_score, t.crop_at = crop, score, now
        if len(t.bank) >= MIN_SAMPLES:
            self._link(t, now)
        return t

    def _link(self, t: Track, now: float) -> None:
        if t.person and self._busy(self.people[t.person], t, now):
            self._split(t, now)
        mine = t.mean()
        scores = sorted(((self._similarity(mine, p, t, now), pid) for pid, p in self.people.items()
                         if p.area == t.area and pid != t.person and not self._busy(p, t, now)), reverse=True)
        if t.person and self._similarity(mine, self.people[t.person], t, now) >= KEEP:
            current = self._similarity(mine, self.people[t.person], t, now)
            if not scores or scores[0][0] < current + MARGIN:
                return
        best, second = (scores + [(-1.0, None), (-1.0, None)])[:2]
        if best[0] >= MATCH and best[0] - second[0] >= MARGIN:
            self._move(t, best[1])
        elif t.person is None:
            self._new_person(t)

    def _new_person(self, t: Track) -> None:
        self.labels[t.area] = self.labels.get(t.area, 0) + 1
        self.count += 1
        pid = f"{self.run}-{self.count}"
        self.people[pid] = Person(pid, self.labels[t.area], t.area)
        self._move(t, pid)

    def _split(self, t: Track, now: float) -> None:
        """Two tracklets of one person are on one screen together (each joined at a moment the other was out of view):
        the one that matches the person's other sightings best keeps the person, the rest start as new people."""
        p = self.people[t.person]
        rivals = [self.tracks[k] for k in p.tracks if k[0] == t.camera and k != (t.camera, t.tid) and k in self.tracks
                  and now - self.tracks[k].last_seen <= BUSY_S]
        here = {(x.camera, x.tid) for x in (t, *rivals)}
        elsewhere = [self.tracks[k] for k in p.tracks if k not in here and k in self.tracks and len(self.tracks[k].bank) >= MIN_SAMPLES]

        def fit(x: Track) -> float:
            return max((float(x.mean() @ o.mean()) for o in elsewhere), default=-1.0) if x.bank else -1.0

        keep = max([*rivals, t], key=fit)   # on a tie the tracklet already there keeps it
        for loser in (*rivals, t):
            if loser is not keep:
                self._new_person(loser)

    def _similarity(self, mine: np.ndarray, p: Person, t: Track, now: float) -> float:
        """Best match against the person's other tracklets seen within the link window; -1 when there are none."""
        others = [self.tracks[k] for k in p.tracks if k != (t.camera, t.tid) and k in self.tracks]
        recent = [o for o in others if now - o.last_seen <= LINK_WINDOW_S and len(o.bank) >= MIN_SAMPLES]
        return max((float(mine @ o.mean()) for o in recent), default=-1.0)

    def _busy(self, p: Person, t: Track, now: float) -> bool:
        """The person is on this camera right now as another tracklet: two people on one screen are never one."""
        return any(k[0] == t.camera and k != (t.camera, t.tid) and k in self.tracks and now - self.tracks[k].last_seen <= BUSY_S
                   for k in p.tracks)

    def _move(self, t: Track, pid: str) -> None:
        if t.person and t.person in self.people:
            old = self.people[t.person]
            old.tracks.discard((t.camera, t.tid))
            if not old.tracks:
                del self.people[old.id]
        t.person = pid
        self.people[pid].tracks.add((t.camera, t.tid))

    def expire(self, now: float) -> None:
        for key in [k for k, t in self.tracks.items() if now - t.last_seen > LINK_WINDOW_S]:
            t = self.tracks.pop(key)
            p = self.people.get(t.person) if t.person else None
            if p:
                p.tracks.discard(key)
                if not p.tracks:
                    del self.people[p.id]


def _crop_jpeg(frame, box: list) -> bytes | None:
    _, x, y, w, h = box[:5]
    fh, fw = frame.shape[:2]
    px, py = round(w * CROP_PAD), round(h * CROP_PAD)
    x1, y1, x2, y2 = max(0, x - px), max(0, y - py), min(fw, x + w + px), min(fh, y + h + py)
    if x2 - x1 < 8 or y2 - y1 < 8:
        return None
    ok, buf = cv2.imencode(".jpg", frame[y1:y2, x1:x2], [cv2.IMWRITE_JPEG_QUALITY, 85])
    return buf.tobytes() if ok else None


_linker: Linker | None = None
_lock = threading.Lock()


def linker() -> Linker | None:
    """The shared linker, or None when the Re-ID model is unavailable (cameras then work alone)."""
    global _linker
    with _lock:
        if _linker is None:
            embedder = reid.load()
            if embedder is None:
                return None
            _linker = Linker(embedder)
        return _linker


def clip_people(link: Linker, camera: str, renumber: dict[int, int], key, out_dir) -> list[dict]:
    """A clip's people that the area knows, with how each looked on the area's other cameras. Writes those crops into
    the clip's folder (person-<number>-<n>.jpg). `renumber`: tracker id -> the clip's person number; `key` turns a
    tracker id into the id the linker knows it by."""
    from datetime import datetime, timezone

    people = []
    for tid, number in sorted(renumber.items(), key=lambda kv: kv[1]):
        p = link.person_of(camera, key(tid))
        if not p:
            continue
        views = []
        for n, v in enumerate(link.views(p.id, camera)):
            name = f"person-{number}-{n}.jpg"
            (out_dir / name).write_bytes(v.jpeg)
            views.append({"camera": v.camera, "at": datetime.fromtimestamp(v.at, timezone.utc).isoformat(), "file": name})
        people.append({"track": number, "person": p.id, "label": p.label, "views": views})
    return people
