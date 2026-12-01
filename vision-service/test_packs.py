"""Checks the pack hook (packs.py): with no pack an upload's result has "sop": null, with the station pack and its models
it has {checked, events}. Run: python test_packs.py (or pytest). Needs ffmpeg; the station half is skipped without the
SOP models (VISION_SOP_MODELS)."""
import os
import subprocess
import tempfile
from pathlib import Path

import packs
import pipeline

SPRITE = pipeline.Sprite(step=1, cols=4, w=160, h=90)


def _analyse() -> dict:
    with tempfile.TemporaryDirectory() as tmp:
        clip = Path(tmp) / "clip.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=duration=2:size=640x360:rate=25",
                        "-pix_fmt", "yuv420p", str(clip)], check=True)
        return pipeline.run(clip, Path(tmp) / "out", SPRITE, 60, pipeline.Progress())


def test_switched_off() -> None:
    os.environ["VISION_STATION"] = "off"
    try:
        assert packs._load() is None
    finally:
        del os.environ["VISION_STATION"]


def test_no_pack() -> None:
    saved, packs.PACK = packs.PACK, None
    try:
        result = _analyse()
        assert packs.KEY in result and result[packs.KEY] is None   # null, never missing: the web app stores it as given
        assert packs.health() == {"packs": []}
    finally:
        packs.PACK = saved


def test_station_pack() -> None:
    from station import PACK, sop

    if not PACK.health()["sop_models"]:
        print("station: skipped, no SOP models in", sop.MODEL_DIR)
        return
    saved, packs.PACK = packs.PACK, PACK
    try:
        result = _analyse()
        assert set(result[packs.KEY]) == {"checked", "events"}
        assert result[packs.KEY]["checked"] and result[packs.KEY]["events"] == []   # a test pattern breaks no rule
        assert packs.health()["packs"] == ["station"]
    finally:
        packs.PACK = saved


if __name__ == "__main__":
    test_switched_off()
    test_no_pack()
    test_station_pack()
    print("packs: ok")
