"""Live analysis of camera streams.

For each camera: a reader thread keeps only the newest frame (so analysis never falls behind the camera), and an
analysis thread checks the camera's check rate (StreamConfig.check_fps, LIVE_FPS when not set) of frames a second for
people, cars, motorcycles and bottles, tracks them, checks gear once a second and keeps an annotated picture for the
live view. If an add-on pack is on (packs.py), a third thread runs its checks on the newest frame at the pack's own
rate, never more often than the camera's. Every SEGMENT_S seconds the frames so far become a clip in the same shape as
an analysed upload (video.mp4, poster, sprite, result.json), and the web app is called back to import it.
"""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import itertools

import cv2
import numpy as np

import areas
import outages
import outbox
import packs
import pipeline
import ppe

log = logging.getLogger("vision")

TORCH_THREADS = max(1, (os.cpu_count() or 4) // 4)   # per process; leaves cores for decoding and a pack's models
# Frames analysed per second for a camera that has no rate of its own (FR-A2). A laptop CPU keeps up with one camera
# at 3, or about two at 1. Keep the default in step with CHECK_FPS in web/lib/camera/constants.ts.
LIVE_FPS = float(os.environ.get("VISION_LIVE_FPS", "3"))
VIEW_FPS = 10           # live picture frames a second: drawn from the newest camera frame, not the analysis rate
SEGMENT_S = float(os.environ.get("VISION_SEGMENT_SECONDS", "30"))
STALL_S = 10            # no new frame for this long means the camera stopped sending
RETRY_S = 5
OPEN_TIMEOUT_S = 10
# RTSP only: a DVR/NVR channel, or OBS re-served by MediaMTX (README, "Connecting cameras"). Keep in step with STREAM in
# web/lib/camera/constants.ts.
URL_PATTERN = re.compile(r"^rtsp://\S+$")
BAD_ADDRESS = "Use an rtsp:// address: a DVR/NVR channel, or OBS through MediaMTX."
CONNECT_FAILED = ("Could not connect to the camera. Check the address, the user name and password in it, "
                  "and that the camera is on the same network as the analysis service.")
# The same failure on a camera that has already given a picture: its settings are right, so do not send people to them.
PICTURE_LOST = ("The camera was working, then stopped sending pictures. If it does not come back soon, check that it "
                "has power and is connected to the network.")


class StreamError(Exception):
    """A problem with the camera connection, worded for the person setting the camera up."""


def _input_args(url: str) -> list[str]:
    # RTSP over TCP: over UDP, lost packets corrupt the picture.
    return ["-rtsp_transport", "tcp", "-i", url]


# Low latency: no input buffering, and only VIEW_FPS frames a second come out (the camera may send 25 or 30), so this
# service has less to read. If frames are not read fast enough, ffmpeg stops reading the camera and the TCP stream
# queues up: the picture then runs minutes behind (seen with four 1080p cameras on a laptop).
_LOW_DELAY = ["-fflags", "nobuffer", "-flags", "low_delay"]


class _FFmpegCapture:
    """Reads a stream through its own ffmpeg process, already fitted to FRAME_W x FRAME_H.
    Decoding runs outside this service: OpenCV's in-process FFmpeg crashed the whole service (segfault, bus error) on
    H.265 camera streams. Now a decoder failure ends only that camera's ffmpeg, and the stream reconnects."""

    def __init__(self, url: str) -> None:
        w, h = pipeline.FRAME_W, pipeline.FRAME_H
        fit = f"fps={VIEW_FPS},scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2"
        self.size = w * h * 3
        self.shape = (h, w, 3)
        self.proc = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-nostdin", *_LOW_DELAY, *_input_args(url), "-an", "-vf", fit, "-pix_fmt", "bgr24", "-f", "rawvideo", "-"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=0,
        )

    def read(self):
        frame = np.empty(self.shape, np.uint8)   # read straight into the array: no copies of a 2.7 MB frame
        view, got = memoryview(frame).cast("B"), 0
        while got < self.size:
            n = self.proc.stdout.readinto(view[got:])
            if not n:
                return False, None
            got += n
        return True, frame

    def release(self) -> None:
        self.proc.kill()
        self.proc.wait()


class _Prefetched:
    """A capture whose first frame was already read (to prove the connection works)."""

    def __init__(self, cap, first) -> None:
        self.cap, self.first = cap, first

    def read(self):
        if self.first is not None:
            frame, self.first = self.first, None
            return True, frame
        return self.cap.read()

    def release(self) -> None:
        self.cap.release()


def open_capture(url: str):
    """Opens a stream address and waits for the first picture. Raises StreamError when there is none within
    OPEN_TIMEOUT_S."""
    if not URL_PATTERN.match(url):
        raise StreamError(BAD_ADDRESS)
    if not shutil.which("ffmpeg"):
        raise StreamError("ffmpeg is not installed on the analysis server.")
    cap = _FFmpegCapture(url)
    got: list = []
    reader = threading.Thread(target=lambda: got.append(cap.read()), daemon=True)
    reader.start()
    reader.join(OPEN_TIMEOUT_S)
    if not got or not got[0][0]:
        cap.release()
        raise StreamError(CONNECT_FAILED)
    return _Prefetched(cap, got[0][1])


PERSON_COLOR = (119, 200, 53)
OBJECT_COLOR = (230, 170, 60)   # BGR blue: objects are context, kept apart from people at a glance


LABEL_SCALE = 0.75


def _box(view, x: int, y: int, w: int, h: int, label: str, color: tuple) -> None:
    cv2.rectangle(view, (x, y), (x + w, y + h), color, 2)
    # White text on a band of the box colour: the live picture is shown scaled down, where thin coloured text is lost.
    (tw, th), base = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, LABEL_SCALE, 2)
    top = y if y < th + base + 8 else y - th - base - 8
    cv2.rectangle(view, (x - 1, top), (x + tw + 10, top + th + base + 8), color, cv2.FILLED)
    cv2.putText(view, label, (x + 5, top + th + 4), cv2.FONT_HERSHEY_SIMPLEX, LABEL_SCALE, (255, 255, 255), 2, cv2.LINE_AA)


MISSING_COLOR = (60, 60, 230)  # BGR red: a person the gear model says is missing something


def _person_label(name: str, gear: dict[str, bool], also: list[str] = ()) -> str:
    notes = [f"no {g}" for g, seen in sorted(gear.items()) if not seen] + [f"also {c}" for c in also]
    return name + (f" - {', '.join(notes)}" if notes else "")


def _annotate(frame, boxes: list, objects: list, check: packs.Checker | None, gear: dict[int, dict[str, bool]],
              names: dict[int, str], also: dict[int, list[str]]) -> bytes:
    """The live-view picture: frame with person and object boxes and the pack's latest finds, as JPEG. A person the
    gear model has decided is missing something is boxed red and named with what is missing; a person the area's other
    cameras saw too is named with them (areas.py)."""
    view = frame.copy()
    if check:
        check.draw(view)
    for tid, x, y, w, h, _, name in objects:
        _box(view, x, y, w, h, f"{name} {tid}", OBJECT_COLOR)
    for tid, x, y, w, h, _ in boxes:
        worn = gear.get(tid, {})
        _box(view, x, y, w, h, _person_label(names.get(tid, f"person {tid}"), worn, also.get(tid, [])), MISSING_COLOR if False in worn.values() else PERSON_COLOR)
    return cv2.imencode(".jpg", view, [cv2.IMWRITE_JPEG_QUALITY, 85])[1].tobytes()


class _Segment:
    """Frames and detections for one clip, written to disk as they arrive."""

    def __init__(self, out_root: Path, gear_model, check: packs.Checker | None, gear_every: int) -> None:
        self.video_id = f"live-{uuid.uuid4().hex[:8]}"
        self.dir = out_root / self.video_id
        self.dir.mkdir(parents=True, exist_ok=True)
        self.started = datetime.now(timezone.utc)
        self.wall_start = time.monotonic()
        self.raw: list = []
        self.raw_objects: list = []
        self.gear_every = gear_every
        self.votes = ppe.GearVotes(gear_model) if gear_model else None
        self.check = check
        self.check_events: list[dict] = []
        # The clip is stored at the usual 25 fps, timed by the real clock: each analysed frame is repeated until the
        # next one arrives. So it plays at true speed however many frames a second this machine manages.
        self.written = 0
        self.last: bytes | None = None
        self.encoder = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{pipeline.FRAME_W}x{pipeline.FRAME_H}",
             "-framerate", str(pipeline.FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast",
             "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(self.dir / "video.mp4")],
            stdin=subprocess.PIPE, stderr=subprocess.PIPE,
        )

    @property
    def seconds(self) -> float:
        return time.monotonic() - self.wall_start

    def _fill_to(self, t: float) -> None:
        """Repeats the last analysed frame up to clip time t (at least once, so no analysed frame is lost)."""
        if self.last is None:
            return
        due = max(round(t * pipeline.FPS), self.written + 1)
        while self.written < due:
            self.encoder.stdin.write(self.last)
            self.written += 1

    def add(self, frame, boxes: list, objects: list) -> None:
        t = self.seconds
        if self.votes and len(self.raw) % self.gear_every == 0:
            self.votes.observe(frame, boxes)
        self._fill_to(t)
        self.raw.append([round(t, 2), boxes])
        self.raw_objects.append([round(t, 2), objects])
        self.last = frame.tobytes()

    def add_events(self, events: list[dict], at: float) -> None:
        """Pack events found on the frame taken at monotonic time `at` (a check takes a while, so not "now")."""
        t = round(max(0.0, at - self.wall_start), 2)
        self.check_events.extend({**e, "t": t} for e in events)

    def finish(self, sprite: pipeline.Sprite, people=lambda renumber, out_dir: []) -> dict | None:
        """Closes the clip. Returns its result, or None (and removes it) when nobody was seen and the pack raised no
        event (a pack event keeps the clip: a fire in an empty forecourt). `people` lists the clip's people its area's
        other cameras saw too (areas.clip_people)."""
        seconds = self.seconds
        self._fill_to(seconds)
        self.encoder.stdin.close()
        if self.encoder.wait() != 0:
            raise RuntimeError(f"clip encoding failed: {self.encoder.stderr.read().decode()[:300]}")
        frames, renumber = pipeline.clean_tracks(self.raw)
        if not renumber and not self.check_events:
            shutil.rmtree(self.dir, ignore_errors=True)
            return None
        pipeline.thumbnails(self.dir / "video.mp4", self.dir, sprite, seconds)
        # Samples per second actually achieved; the rules use it to turn confirmation time into samples.
        sample_fps = round(len(self.raw) / seconds, 2)
        result = {
            "duration_s": round(seconds, 2), "fps": pipeline.FPS, "recorded_at": self.started.isoformat(),
            "tracks": {"fps": sample_fps, "w": pipeline.FRAME_W, "h": pipeline.FRAME_H, "frames": frames},
            "objects": pipeline.objects_result(self.raw_objects, sample_fps),
            "gear": {"checked": ppe.CHECKED, "sightings": self.votes.results(renumber)} if self.votes else {"checked": [], "sightings": []},
            packs.KEY: self.check.result(self.check_events) if self.check else None,
            "people": people(renumber, self.dir),
        }
        (self.dir / "result.json").write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
        return result

    def discard(self) -> None:
        try:
            self.encoder.stdin.close()
            self.encoder.wait(timeout=10)
        except Exception:
            self.encoder.kill()
        shutil.rmtree(self.dir, ignore_errors=True)


@dataclass
class StreamConfig:
    camera_id: str
    url: str
    out_root: str
    callback_url: str
    sprite: dict
    check_fps: float | None = None      # frames checked a second (FR-A2); None: LIVE_FPS. Defaulted so older streams.json loads
    area: str = ""                      # cameras with the same area are linked (areas.py); empty: this camera works alone

    @property
    def rate(self) -> float:
        return float(self.check_fps or LIVE_FPS)


@dataclass
class Status:
    state: str = "connecting"           # connecting | live | error | stopped
    error: str | None = None
    people: int = 0
    objects: dict[str, int] | None = None   # cars, motorcycles, bottles in view now, by name (pipeline.OBJECTS)
    check_fps: float = 0.0              # the camera's configured check rate
    fps: float = 0.0                    # frames actually analysed per second; below check_fps means the machine is too slow
    clips_sent: int = 0
    last_clip_at: str | None = None
    clips_waiting: int = 0              # clips kept here because the web app could not be reached (outbox.py)
    down_since: str | None = None       # start of the outage going on now (outages.py), or None
    outages_last_day: int = 0
    pack: dict | None = None            # the pack's last check (Checker.snapshot), for the live view's side panel
    # Gear verdicts so far for the people in view: [{"person": 3, "name": "P2", "worn": ["vest"], "missing": ["helmet"]}];
    # name as on the live picture (Stream._name)
    gear: list[dict] | None = None

    def as_dict(self) -> dict:
        """The status as the web app reads it: the pack's snapshot under packs.KEY."""
        out = dict(self.__dict__)
        out[packs.KEY] = out.pop("pack")
        return out


def _gear_by_name(people: list[tuple[int, str, dict[str, bool]]]) -> list[dict]:
    """One entry per name: if a person is briefly two tracklets, their verdicts are listed once, and gear either one
    misses counts as missing (the cautious side)."""
    merged: dict[str, dict] = {}
    for tid, name, gear in people:
        entry = merged.setdefault(name, {"person": tid, "name": name, "worn": set(), "missing": set()})
        entry["worn"] |= {g for g, seen in gear.items() if seen}
        entry["missing"] |= {g for g, seen in gear.items() if not seen}
    return [{**e, "worn": sorted(e["worn"] - e["missing"]), "missing": sorted(e["missing"])} for e in merged.values()]


def _count(objects: list) -> dict[str, int]:
    """Objects in view by name, e.g. {"car": 2}."""
    counts: dict[str, int] = {}
    for *_, name in objects:
        counts[name] = counts.get(name, 0) + 1
    return counts


# Tracker ids restart at 1 with every new detector, so each session's ids are told apart for the linker.
_sessions = itertools.count(1)
SESSION_IDS = 1_000_000


class Stream:
    """Runs live analysis for one camera until stopped, reconnecting after failures."""

    def __init__(self, cfg: StreamConfig) -> None:
        self.cfg = cfg
        self.status = Status(check_fps=cfg.rate)
        self._boxes: list = []                     # person boxes from the latest analysed frame
        self._objects: list = []                   # object boxes from the latest analysed frame
        self._check: packs.Checker | None = None   # the pack's checker; draws its latest finds on the live view
        # Gear verdicts per tracker id: the current clip's, over the last clip's, so the picture does not go blank
        # each time a new clip starts and has too few votes yet.
        self._gear: dict[int, dict[str, bool]] = {}
        self._gear_before: dict[int, dict[str, bool]] = {}
        self._stop = threading.Event()
        self._frame = None
        self._frame_at = 0.0
        self._segment: _Segment | None = None
        self._segment_lock = threading.Lock()   # the pack thread adds events to the clip the analysis thread may be closing
        self._link: areas.Linker | None = None    # set while live when the camera has an area and the Re-ID model loaded
        self._tid_base = 0
        self._worked = False   # had a picture at least once, so a failed reconnect is a lost picture, not wrong settings
        self.outage = outages.Tracker(cfg.camera_id)
        self.status.outages_last_day = outages.count_last_day(cfg.camera_id)
        self._thread = threading.Thread(target=self._run, daemon=True, name=f"live-{cfg.camera_id}")

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self.status.state = "stopped"

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                self._session()
            except StreamError as err:
                said = str(err)
                self.status.state, self.status.error = "error", PICTURE_LOST if self._worked and said == CONNECT_FAILED else said
                log.warning("stream %s: %s", self.cfg.camera_id, err)
            except Exception:
                log.exception("stream %s crashed", self.cfg.camera_id)
                self.status.state, self.status.error = "error", "Live analysis failed on the server. Check the vision service log."
            if self._stop.is_set():
                break   # stopped on purpose (address changed or cleared): not an outage
            self.outage.down(self.status.error or "Connection lost")
            self.status.down_since = self.outage.down_since
            self.status.people, self.status.objects, self.status.pack = 0, None, None
            self._stop.wait(RETRY_S)

    def _read(self, cap, done: threading.Event) -> None:
        """Keeps only the newest frame, so analysis always looks at "now"."""
        while not done.is_set():
            ok, frame = cap.read()
            if not ok:
                done.set()
                return
            self._frame, self._frame_at = frame, time.monotonic()

    def view_frame(self):
        """The newest camera frame, or None when not live. The live picture is drawn from it at VIEW_FPS so it moves
        smoothly even when the models manage a check only every second or two (the boxes then trail a little)."""
        return self._frame if self.status.state == "live" else None

    def view_jpeg(self, frame) -> bytes:
        link, boxes = self._link, self._boxes
        also = {tid: link.also_on(self.cfg.camera_id, self._tid_base + tid) for tid, *_ in boxes} if link else {}
        names = {tid: self._name(tid) for tid, *_ in boxes}
        return _annotate(pipeline.letterbox(frame), boxes, self._objects, self._check, self._gear, names, also)

    def _name(self, tid: int) -> str:
        """How a person is named on the live view: the area's name (P3, the same on every camera of the area) once the
        linker knows them, else this camera's own tracker number."""
        p = self._link.person_of(self.cfg.camera_id, self._tid_base + tid) if self._link else None
        return f"P{p.label}" if p else f"person {tid}"

    def _offer(self, frame, boxes: list) -> None:
        """Hands the frame to the area linker, with this session's tracker ids."""
        self._link.offer(self.cfg.camera_id, self.cfg.area, frame, [[self._tid_base + b[0], *b[1:]] for b in boxes])

    def _people(self, renumber: dict[int, int], out_dir: Path) -> list[dict]:
        link, base = self._link, self._tid_base
        return areas.clip_people(link, self.cfg.camera_id, renumber, lambda tid: base + tid, out_dir) if link else []

    def _run_checks(self, check: packs.Checker, done: threading.Event) -> None:
        """The pack's checks on the newest frame, every check.interval_s (never more often than the camera's check
        rate), timed by the real clock."""
        interval = max(check.interval_s, 1 / self.cfg.rate)
        while not done.is_set() and not self._stop.is_set():
            tick = time.monotonic()
            frame = self._frame
            if frame is not None:
                try:
                    events = check.observe(tick, pipeline.letterbox(frame))
                except Exception:
                    log.exception("stream %s: pack check failed", self.cfg.camera_id)
                    events = []
                self.status.pack = check.snapshot()
                with self._segment_lock:
                    if self._segment is not None and events:
                        self._segment.add_events(events, tick)
            self._stop.wait(max(0.05, interval - (time.monotonic() - tick)))

    def _session(self) -> None:
        self.status.state, self.status.error = "connecting", None
        self._frame = None
        cap = open_capture(self.cfg.url)
        done = threading.Event()
        threading.Thread(target=self._read, args=(cap, done), daemon=True).start()
        import torch
        from ultralytics import YOLO

        torch.set_num_threads(TORCH_THREADS)
        detector = YOLO(pipeline.MODEL)  # one per stream: the tracker keeps state inside the model
        gear = ppe.load()
        check = packs.checker(live=True)
        sprite = pipeline.Sprite(**self.cfg.sprite)
        rate = self.cfg.rate
        gear_every = max(1, round(rate))   # gear once a second
        segment = _Segment(Path(self.cfg.out_root), gear, check, gear_every)
        with self._segment_lock:
            self._segment = segment
        self._check = check
        self._tid_base = next(_sessions) * SESSION_IDS
        self._link = areas.linker() if areas.area_key(self.cfg.area) else None
        offered = 0.0
        if check:
            threading.Thread(target=self._run_checks, args=(check, done), daemon=True).start()
        self._frame_at = time.monotonic()
        try:
            while not self._stop.is_set():
                tick = time.monotonic()
                if done.is_set() or tick - self._frame_at > STALL_S:
                    raise StreamError("The camera stopped sending pictures. Reconnecting…")
                frame = self._frame
                if frame is None:
                    self._stop.wait(0.1)
                    continue
                frame = pipeline.letterbox(frame)
                r = detector.track(frame, classes=pipeline.CLASSES, conf=0.35, iou=0.5, tracker="bytetrack.yaml", persist=True, verbose=False)[0]
                boxes, objects = pipeline.split_boxes(r)
                segment.add(frame, boxes, objects)
                self._boxes, self._objects = boxes, objects
                self.status.state, self.status.people, self.status.objects = "live", len(boxes), _count(objects)
                self._worked = True
                self._update_gear(segment, boxes)
                if self._link and tick - offered >= areas.OFFER_EVERY_S:
                    self._offer(frame, boxes)
                    offered = tick
                if self.outage.down_since:   # back after an outage: log it
                    self.outage.up()
                    self.status.down_since, self.status.outages_last_day = None, outages.count_last_day(self.cfg.camera_id)
                if segment.seconds >= SEGMENT_S:
                    self.status.fps = round(len(segment.raw) / max(0.001, time.monotonic() - segment.wall_start), 1)
                    with self._segment_lock:
                        finished, segment = segment, _Segment(Path(self.cfg.out_root), gear, check, gear_every)
                        self._segment = segment
                    self._gear_before = self._gear
                    self._send(finished, sprite)
                self._stop.wait(max(0.0, 1 / rate - (time.monotonic() - tick)))
        finally:
            done.set()
            cap.release()
            with self._segment_lock:
                self._segment = None
            self._boxes, self._objects, self._check = [], [], None
            if self._link:
                self._link.forget(self.cfg.camera_id)
            self._gear, self._gear_before, self.status.gear = {}, {}, None
            segment.discard()

    def _update_gear(self, segment: _Segment, boxes: list) -> None:
        if not segment.votes:
            return
        now = segment.votes.current()
        self._gear = {tid: {**self._gear_before.get(tid, {}), **now.get(tid, {})} for tid in {*self._gear_before, *now}}
        in_view = sorted({tid for tid, *_ in boxes} & self._gear.keys())
        self.status.gear = _gear_by_name([(tid, self._name(tid), self._gear[tid]) for tid in in_view])

    def _send(self, segment: _Segment, sprite: pipeline.Sprite) -> None:
        """Finishes a clip and tells the web app to import it. A clip with nobody in it is dropped. If the app cannot
        be reached, the clip is kept and sent later (outbox.py)."""
        if segment.finish(sprite, self._people) is None:
            return
        url = f"{self.cfg.callback_url}/{segment.video_id}"
        result = outbox.deliver(url)
        if result:
            self.status.clips_sent += 1
            self.status.last_clip_at = datetime.now(timezone.utc).isoformat()
        elif result is False:
            log.warning("stream %s: web app not reachable; clip %s kept to send later", self.cfg.camera_id, segment.video_id)
            outbox.keep(segment.dir, url)
            self.status.clips_waiting += 1
        else:
            log.warning("stream %s: web app refused clip %s", self.cfg.camera_id, segment.video_id)
            shutil.rmtree(segment.dir, ignore_errors=True)


class Streams:
    """All running streams, saved to a file so they come back after a service restart."""

    def __init__(self, state_file: Path) -> None:
        self.file = state_file
        self.lock = threading.Lock()
        self.running: dict[str, Stream] = {}
        self.roots: set[Path] = set()   # output folders seen, so clips waiting there are sent even after a camera stops
        outbox.start(lambda: set(self.roots), self._count_waiting)

    def _count_waiting(self, counts: dict[str, int]) -> None:
        for stream in list(self.running.values()):
            stream.status.clips_waiting = counts.get(stream.cfg.callback_url, 0)

    def resume(self) -> None:
        if not self.file.is_file():
            return
        configs = [StreamConfig(**raw) for raw in json.loads(self.file.read_text(encoding="utf-8"))]
        # A clip cut short by a crash or restart has no result.json; nothing will ever import it.
        for root in {Path(c.out_root) for c in configs}:
            for unfinished in root.glob("live-*"):
                if not (unfinished / "result.json").is_file():
                    shutil.rmtree(unfinished, ignore_errors=True)
        for cfg in configs:
            self._start(cfg)

    def put(self, cfg: StreamConfig) -> None:
        with self.lock:
            self._remove(cfg.camera_id)
            self._start(cfg)
            self._save()

    def delete(self, camera_id: str) -> bool:
        with self.lock:
            found = self._remove(camera_id)
            self._save()
            return found

    def get(self, camera_id: str) -> Stream | None:
        return self.running.get(camera_id)

    def _start(self, cfg: StreamConfig) -> None:
        self.roots.add(Path(cfg.out_root))
        stream = Stream(cfg)
        self.running[cfg.camera_id] = stream
        stream.start()

    def _remove(self, camera_id: str) -> bool:
        stream = self.running.pop(camera_id, None)
        if stream:
            stream.stop()
        return stream is not None

    def _save(self) -> None:
        # Stream addresses can hold camera passwords; this file stays on the analysis server and out of git.
        self.file.write_text(json.dumps([s.cfg.__dict__ for s in self.running.values()], indent=1), encoding="utf-8")
