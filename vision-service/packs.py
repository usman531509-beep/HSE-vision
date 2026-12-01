"""Optional add-on packs: site-specific checks joined to the core service at this one hook point.

The core (pipeline.py, live.py, app.py) finds and tracks people, objects and gear on any site. A pack adds its own
checks on sampled frames of uploads and live streams; what it finds goes into results and live status under KEY.
There is one pack today, petrol station (station/), on unless VISION_STATION=off. This is the only file that imports
it: without the folder (or the import below) the core runs as before, minus the pack's checks.
"""
from __future__ import annotations

import logging
import os
from typing import Protocol

log = logging.getLogger("vision")

# Where the web app reads a pack's findings: results' "sop" ({checked, events}) and live status' "sop" (a snapshot).
# null when no pack checks anything. Never left out of a result: the web app stores the field as given
# (camera-db.ts updateVideo), and SQLite cannot store a missing value.
KEY = "sop"


class Checker(Protocol):
    """A pack's checks on one uploaded video or one live stream. Its state carries across a stream's clips."""

    interval_s: float   # seconds between checks wanted; a live stream never checks more often than its camera rate

    def observe(self, t: float, frame) -> list[dict]:
        """Checks one letterboxed frame at time t (s). Returns the events confirmed on it, without "t"."""

    def result(self, events: list[dict]) -> dict:
        """The KEY part of a video's or clip's result, given its events (each with "t", seconds into the clip)."""

    def snapshot(self) -> dict:
        """What the last check saw, for the live status."""

    def draw(self, view) -> None:
        """Adds the latest finds to a live-view frame (people and objects are drawn by the core)."""


class Pack(Protocol):
    name: str

    def health(self) -> dict:
        """Merged into /health."""

    def checker(self, live: bool) -> Checker | None:
        """A fresh checker for an upload (live=False) or a live stream, or None when it has nothing to check."""


def _load() -> Pack | None:
    if os.environ.get("VISION_STATION", "on").strip().lower() == "off":
        log.info("station pack switched off (VISION_STATION=off)")
        return None
    try:
        from station import PACK as station
    except ModuleNotFoundError as err:
        if err.name != "station":
            log.exception("station pack could not be loaded; running without it")
        return None
    except Exception:
        log.exception("station pack could not be loaded; running without it")
        return None
    return station


PACK = _load()


def checker(live: bool) -> Checker | None:
    """The pack's checker, or None (no pack, or it failed: logged, and the video is analysed without it)."""
    if PACK is None:
        return None
    try:
        return PACK.checker(live)
    except Exception:
        log.exception("%s pack: checks could not start", PACK.name)
        return None


def health() -> dict:
    if PACK is None:
        return {"packs": []}
    try:
        return {"packs": [PACK.name], **PACK.health()}
    except Exception:
        log.exception("%s pack: health failed", PACK.name)
        return {"packs": [PACK.name]}
