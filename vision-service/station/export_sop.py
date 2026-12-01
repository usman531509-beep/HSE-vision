"""One-off: exports the team's SOP models (hse_ml registry) to ONNX for sop.py.

    python -m station.export_sop "/path/to/hse_ml/registry"      (from vision-service/)

A .pt file is a Python pickle and runs code when loaded, so each one is checked against the SHA-256 recorded in the
hse_ml registry (models.yaml, 2026-11-27) before it is opened. The service itself only ever loads the ONNX files.
Prints the SHA-256 of each export: pin those in sop.MODELS.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

from station import sop

# From hse_ml registry/models.yaml.
PT_SHA256 = {
    "detector_v4": "15daa6e2c14ab770a0371afc6bec3b7a98a089c75491a6ed54d53ae04a480b1f",
    "ppe": "2a4845afc3d29ca56b9d6f48c322afd6bcac3e752ad8a634b9cedbbf6d2a2fe0",
    "site": "7a221eae0a43d4fc73fc4655a1ee95d5ed691361bbee841e993015a362f851b2",
    "fire": "fc6306db2e952cee17987ca66c26c3ff9c21c4ed50762961aa71425601e3d529",
    "spill": "5e7fb6d6b0df6958a5bc4d3d6409195902fc00462d4b22ab0043312dc045e4a1",
    "smoking": "f75e3bcede0a2635784e4442db40cbbe5cdcc07c2c5ec5d0c661247389910129",
}


def main(registry: Path) -> None:
    from ultralytics import YOLO

    sop.MODEL_DIR.mkdir(parents=True, exist_ok=True)
    for name, spec in sop.MODELS.items():
        pt = registry / f"{name}.pt"
        digest = sop._sha256(pt)
        if digest != PT_SHA256[name]:
            sys.exit(f"{pt}: SHA-256 {digest} does not match the registry; not loading it")
        onnx = Path(YOLO(str(pt)).export(format="onnx", imgsz=spec.imgsz, dynamic=False, half=False))
        target = sop.MODEL_DIR / f"{name}.onnx"
        shutil.move(onnx, target)
        print(f'"{name}": {sop._sha256(target)!r}')


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
