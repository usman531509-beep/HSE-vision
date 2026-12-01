"""FR-B4: evidence for one event: a clip from PRE_S before to POST_S after it, and a key frame with the finding boxed.

Cut from the video already stored for the upload or live clip, so it is at most the length of that video: a live
clip is 30 s, so an event clip is always 10 to 20 s even when the event is near the clip's start or end.
Writes <video dir>/events/<name>.mp4, .jpg (boxed, for people) and .raw.jpg (the same frame unmarked, for training
data, FR-D5); existing files are left alone, so asking twice is cheap.
When a local VLM is configured (vlm.py, FR-C1) it also writes <name>.txt, a plain description of the key frame.
"""
from __future__ import annotations

import logging
import subprocess
from pathlib import Path

import cv2

import pipeline
import vlm

log = logging.getLogger("vision")

PRE_S, POST_S = 10.0, 10.0
BOX_BGR = (90, 106, 255)   # the web app's "act" overlay colour (#ff6a5a)


def _key_frame(video: Path, t: float, box: list[int] | None, label: str, out: Path, raw: Path) -> None:
    cap = cv2.VideoCapture(str(video))
    try:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
    finally:
        cap.release()
    if not ok:
        raise RuntimeError(f"no frame at {t:.2f} s")
    # The unmarked frame first: a drawn box would teach a model to look for red rectangles.
    if not raw.is_file():
        cv2.imwrite(str(raw), frame, [cv2.IMWRITE_JPEG_QUALITY, 95])
    if out.is_file():
        return
    if box:
        x, y, w, h = box
        cv2.rectangle(frame, (x, y), (x + w, y + h), BOX_BGR, 3)
        cv2.putText(frame, label, (x, max(18, y - 8)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, BOX_BGR, 2, cv2.LINE_AA)
    cv2.imwrite(str(out), frame, [cv2.IMWRITE_JPEG_QUALITY, 88])


def make(video_dir: Path, items: list[dict]) -> None:
    """items: [{name, t, box | None, label, detail}]. Errors are logged per event, so one bad event does not stop the rest."""
    video = video_dir / "video.mp4"
    if not video.is_file():
        log.warning("evidence: no video in %s", video_dir)
        return
    seconds = pipeline._probe_seconds(video)
    out_dir = video_dir / "events"
    out_dir.mkdir(exist_ok=True)
    for item in items:
        clip, frame, raw = (out_dir / f"{item['name']}{ext}" for ext in (".mp4", ".jpg", ".raw.jpg"))
        t = min(max(0.0, float(item["t"])), seconds)
        try:
            if not frame.is_file() or not raw.is_file():
                _key_frame(video, t, item.get("box"), item.get("label", ""), frame, raw)
            if not clip.is_file():
                start, end = max(0.0, t - PRE_S), min(seconds, t + POST_S)
                tmp = clip.with_suffix(".part.mp4")
                subprocess.run(
                    ["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.2f}", "-to", f"{end:.2f}", "-i", str(video), "-an",
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(tmp)],
                    check=True, capture_output=True, timeout=120,
                )
                tmp.replace(clip)   # appears only when complete, so the web app never serves half a file
        except Exception as err:
            log.warning("evidence for %s/%s failed: %s", video_dir.name, item["name"], err)
        # Last, so a slow model never holds up the clips; write_note logs and swallows its own failures.
        note = out_dir / f"{item['name']}.txt"
        if vlm.enabled() and frame.is_file() and not note.is_file():
            vlm.write_note(frame, item.get("label", ""), item.get("detail", ""), note)
