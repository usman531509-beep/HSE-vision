"""FR-C1: a plain-language description of an event's key frame, written by a local vision-language model (VLM).

Optional and off unless both VISION_VLM_URL (an Ollama server, e.g. http://127.0.0.1:11434) and VISION_VLM_MODEL
(e.g. moondream or llava) are set. Uses Ollama's /api/generate with the stdlib, so it adds no dependency. The text is
a reviewer's aid, not a finding: the rules decide what is an event, and the web app labels this as AI-written.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import urllib.request
from pathlib import Path

log = logging.getLogger("vision")

URL = os.environ.get("VISION_VLM_URL", "").rstrip("/")
MODEL = os.environ.get("VISION_VLM_MODEL", "")
# A small model on CPU takes 5 to 60 s per frame; past this the event simply has no AI description.
TIMEOUT_S = float(os.environ.get("VISION_VLM_TIMEOUT", "120"))
MAX_CHARS = 400

PROMPT = (
    "You are helping a safety reviewer at a petrol station or factory check a camera alert.\n"
    "Rule that raised the alert: {label}.\n"
    "What the detector found: {detail}.\n"
    "The finding is outlined with a red box in the picture.\n"
    "In one or two short, plain sentences, describe only what is visible in the picture that matters for this rule. "
    "Do not guess at anything you cannot see, do not name people, and do not give advice."
)


def enabled() -> bool:
    return bool(URL and MODEL)


def describe(frame: Path, label: str, detail: str) -> str:
    """Asks the model about one key frame. Raises on any failure; the caller decides what that means."""
    body = json.dumps({
        "model": MODEL,
        "prompt": PROMPT.format(label=label or "unknown", detail=detail or "not given"),
        "images": [base64.b64encode(frame.read_bytes()).decode("ascii")],
        "stream": False,
        # Low temperature and a short answer: a reviewer wants the same plain words each time, not prose.
        "options": {"temperature": 0, "num_predict": 120},
    }).encode()
    req = urllib.request.Request(f"{URL}/api/generate", data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as res:
        text = str(json.load(res).get("response", ""))
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        raise RuntimeError("empty answer")
    return text[:MAX_CHARS]


def write_note(frame: Path, label: str, detail: str, out: Path) -> None:
    """Writes the description next to the key frame. Never raises: evidence stands without it."""
    try:
        text = describe(frame, label, detail)
        tmp = out.with_suffix(".part.txt")
        tmp.write_text(text + "\n", encoding="utf-8")
        tmp.replace(out)   # appears only when complete, like the clip
    except Exception as err:
        log.warning("AI description for %s failed: %s", frame.name, err)
