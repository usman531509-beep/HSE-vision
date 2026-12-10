"""Appearance embeddings for cross-camera linking (areas.py): a person crop becomes 512 numbers that are close for the
same person, whatever camera saw them. Clothing, build and colours carry it; a face is not needed and not used.

Model: reid-vit-tiny (Apache-2.0, ONNX), distilled from DINOv2 on CC-licensed person crops; its card says it was not
trained on the research-only re-ID sets (Market-1501, MSMT17, DukeMTMC). ONNX, never a .pt pickle.
"""
from __future__ import annotations

import hashlib
import logging
import os
import urllib.request
from pathlib import Path
from threading import Lock

import cv2
import numpy as np

log = logging.getLogger("vision")

# Pinned to one revision and checked by hash, so a changed upload on the model page cannot slip in.
MODEL_URL = ("https://huggingface.co/obendidi/reid-vit-tiny-ONNX/resolve/"
             "a8b6bfced2ddd201134ef5b5ce43e74eac997dec/onnx/model.onnx")
MODEL_SHA256 = "d962c772a09802ea5b56f421211bc95f883ec6f8ae06ff00402f8f1214ce710a"
MODEL_PATH = Path(os.environ.get("VISION_REID_MODEL", Path(__file__).parent / "models" / "reid.onnx"))

BATCH = 8                       # the export has a fixed batch: fewer crops are padded with zeros
H, W = 256, 128
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)
MIN_HEIGHT = 96                 # px in the 1280x720 frame: smaller crops are too blurry to tell people apart
MIN_CONF = 0.5


def _download() -> None:
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = MODEL_PATH.with_suffix(".part")
    log.info("downloading re-identification model to %s", MODEL_PATH)
    urllib.request.urlretrieve(MODEL_URL, tmp)
    digest = hashlib.sha256(tmp.read_bytes()).hexdigest()
    if digest != MODEL_SHA256:
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"re-identification model hash mismatch ({digest})")
    tmp.replace(MODEL_PATH)


class Embedder:
    """One ONNX session, shared by every camera (onnxruntime sessions are safe to call from several threads)."""

    def __init__(self, path: Path) -> None:
        import onnxruntime as ort

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = max(1, (os.cpu_count() or 4) // 4)
        self.session = ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])
        self.input = self.session.get_inputs()[0].name

    def embed(self, frame, boxes: list) -> dict[int, np.ndarray]:
        """Unit-length embeddings of the person boxes ([id, x, y, w, h, conf]) big and sure enough to be worth one, by
        tracker id."""
        picked = [(b[0], crop) for b in boxes if (crop := usable_crop(frame, b)) is not None]
        out: dict[int, np.ndarray] = {}
        for start in range(0, len(picked), BATCH):
            chunk = picked[start:start + BATCH]
            batch = np.zeros((BATCH, 3, H, W), np.float32)
            for i, (_, crop) in enumerate(chunk):
                batch[i] = _prepare(crop)
            vectors = self.session.run(None, {self.input: batch})[0].astype(np.float32)
            for i, (tid, _) in enumerate(chunk):
                out[tid] = unit(vectors[i])
        return out


def usable_crop(frame, box: list):
    """The person's pixels, or None when the box is too small or unsure to describe the person."""
    _, x, y, w, h, conf = box[:6]
    if h < MIN_HEIGHT or conf < MIN_CONF:
        return None
    fh, fw = frame.shape[:2]
    x1, y1, x2, y2 = max(0, x), max(0, y), min(fw, x + w), min(fh, y + h)
    return frame[y1:y2, x1:x2] if x2 - x1 > 8 and y2 - y1 > 8 else None


def _prepare(crop) -> np.ndarray:
    rgb = cv2.cvtColor(cv2.resize(crop, (W, H)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    return ((rgb - MEAN) / STD).transpose(2, 0, 1)


def unit(v: np.ndarray) -> np.ndarray:
    return v / max(float(np.linalg.norm(v)), 1e-9)


_embedder: Embedder | None = None
_lock = Lock()


def load() -> Embedder | None:
    """The shared embedder, downloaded on first use. None when it cannot be had: cameras then work alone."""
    global _embedder
    with _lock:
        if _embedder is None:
            try:
                if not MODEL_PATH.is_file():
                    _download()
                _embedder = Embedder(MODEL_PATH)
            except Exception:
                log.exception("re-identification model unavailable; cameras will not be linked")
                return None
        return _embedder
