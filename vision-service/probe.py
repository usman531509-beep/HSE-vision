"""The "Check the picture" step of camera setup: one frame from a stream address, or why there is none.

The reason is a short code, not a sentence: the web app words it for the person setting the camera up, because it
knows what they were connecting (a recorder, OBS, a typed address) and this service does not.
"""
from __future__ import annotations

import base64
import re
import shutil
import subprocess

import cv2
import numpy as np

TIMEOUT_S = 15          # an H.265 camera can take a few seconds to send its first whole picture
PREVIEW_W = 640

# What ffmpeg prints, checked in order; the first match wins. Keep the codes in step with StreamFailure in
# web/lib/camera/stream-failures.ts.
_REASONS: list[tuple[str, re.Pattern[str]]] = [
    ("auth", re.compile(r"\b401\b|Unauthorized", re.I)),
    ("forbidden", re.compile(r"\b403\b|Forbidden", re.I)),
    ("not_found", re.compile(r"\b(404|454)\b|Not Found|no stream is available", re.I)),
    ("refused", re.compile(r"Connection refused|actively refused", re.I)),
    ("unknown_host", re.compile(r"Name or service not known|Failed to resolve|resolve hostname|getaddrinfo|nodename nor servname", re.I)),
    ("unreachable", re.compile(r"timed out|No route to host|Network is unreachable|Host is unreachable", re.I)),
    ("not_video", re.compile(r"Invalid data found|does not contain any stream|Server returned 4\d\d|method DESCRIBE failed", re.I)),
]


class ProbeError(Exception):
    """Something wrong on this side (no ffmpeg), not with the camera."""


def reason(stderr: str) -> str:
    """The failure code for what ffmpeg printed; `failed` when nothing in it is recognised."""
    return next((code for code, pattern in _REASONS if pattern.search(stderr)), "failed")


def snapshot(url: str) -> dict:
    """Connects once and returns the picture size and a small JPEG preview, or `{"ok": False, "reason": code}`."""
    if not shutil.which("ffmpeg"):
        raise ProbeError("ffmpeg is not installed on the analysis server.")
    # Keyframes only: joined mid-stream, the first frames lack the picture they build on and decode black or smeared.
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-rtsp_transport", "tcp", "-skip_frame", "nokey", "-i", url,
           "-frames:v", "1", "-an", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "3", "-"]
    try:
        run = subprocess.run(cmd, capture_output=True, timeout=TIMEOUT_S)
    except subprocess.TimeoutExpired:
        # Nothing at all within the time: no device at that address, or a firewall dropping the connection.
        return {"ok": False, "reason": "unreachable"}
    frame = cv2.imdecode(np.frombuffer(run.stdout, np.uint8), cv2.IMREAD_COLOR) if run.stdout else None
    if frame is None:
        return {"ok": False, "reason": reason(run.stderr.decode("utf-8", "replace"))}
    h, w = frame.shape[:2]
    small = cv2.resize(frame, (PREVIEW_W, round(h * PREVIEW_W / w)), interpolation=cv2.INTER_AREA) if w > PREVIEW_W else frame
    jpeg = cv2.imencode(".jpg", small, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()
    return {"ok": True, "width": w, "height": h, "preview": base64.b64encode(jpeg).decode("ascii")}
