"""FR-A3: a log of every time a camera stopped sending pictures, kept on the analysis machine.

One JSON line per ended outage: camera, start, end, seconds, reason. Kept here, not in the web app, so an outage is
recorded even while the app (or the network to it) is down. The file is trimmed to the newest MAX_LINES.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

FILE = Path(os.environ.get("VISION_OUTAGES_FILE", Path(__file__).parent / "outages.jsonl"))
MAX_LINES = 5000
_lock = threading.Lock()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Tracker:
    """Follows one camera's connection and writes an outage when it comes back."""

    def __init__(self, camera_id: str) -> None:
        self.camera_id = camera_id
        self.down_since: str | None = None
        self.reason = ""

    def down(self, reason: str) -> None:
        if self.down_since is None:
            self.down_since, self.reason = _now(), reason

    def up(self) -> None:
        if self.down_since is None:
            return
        end = _now()
        seconds = round((datetime.fromisoformat(end) - datetime.fromisoformat(self.down_since)).total_seconds())
        _append({"camera_id": self.camera_id, "start": self.down_since, "end": end, "seconds": seconds, "reason": self.reason})
        self.down_since = None


def _append(record: dict) -> None:
    with _lock:
        lines = FILE.read_text(encoding="utf-8").splitlines() if FILE.is_file() else []
        lines.append(json.dumps(record))
        if len(lines) > MAX_LINES:
            lines = lines[-MAX_LINES:]
        tmp = FILE.with_suffix(".tmp")
        tmp.write_text("\n".join(lines) + "\n", encoding="utf-8")
        tmp.replace(FILE)


def recent(camera_id: str, limit: int = 50) -> list[dict]:
    """A camera's ended outages, newest first."""
    with _lock:
        lines = FILE.read_text(encoding="utf-8").splitlines() if FILE.is_file() else []
    out = []
    for line in reversed(lines):
        try:
            record = json.loads(line)
        except ValueError:
            continue
        if record.get("camera_id") == camera_id:
            out.append(record)
            if len(out) >= limit:
                break
    return out


def count_last_day(camera_id: str) -> int:
    since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    return sum(1 for r in recent(camera_id, MAX_LINES) if r["start"] >= since)
