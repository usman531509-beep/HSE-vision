"""The station pack's side of the core hook (packs.Pack, packs.Checker): SOP checks on uploads and live streams.

Results carry {checked, events: [{type, t, confidence, since_s, box}]} and live status the Observer snapshot
{unloading, detections, rules}; the web app reads both under packs.KEY ("sop").
"""
from __future__ import annotations

import os

from . import sop

# SOP checks per second. The ensemble is six models, so it samples far less often than person tracking; on a live
# stream a laptop CPU reaches about 1, and the core never checks more often than the camera's own check rate.
VIDEO_FPS = float(os.environ.get("VISION_SOP_FPS", "1"))
LIVE_FPS = float(os.environ.get("VISION_SOP_LIVE_FPS", "1"))


class SopCheck:
    """The SOP rules on one uploaded video or one live stream (the Observer's state carries across live clips)."""

    def __init__(self, ensemble: sop.Ensemble, fps: float) -> None:
        self.ensemble = ensemble
        self.observer = sop.Observer(ensemble)
        self.interval_s = 1 / fps

    def observe(self, t: float, frame) -> list[dict]:
        return self.observer.observe(t, frame)

    def result(self, events: list[dict]) -> dict:
        return {"checked": self.ensemble.checked, "events": events}

    def snapshot(self) -> dict:
        return self.observer.snapshot()

    def draw(self, view) -> None:
        sop.draw(view, self.observer.latest)


class StationPack:
    name = "station"

    def health(self) -> dict:
        return {"sop_models": sorted(n for n in sop.MODELS if (sop.MODEL_DIR / f"{n}.onnx").is_file())}

    def checker(self, live: bool) -> SopCheck | None:
        """None when no SOP model is installed: videos are then analysed without SOP checks."""
        ensemble = sop.load()
        return SopCheck(ensemble, LIVE_FPS if live else VIDEO_FPS) if ensemble else None
