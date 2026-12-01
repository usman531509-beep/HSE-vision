"""FR-B5: live clips the web app could not take are kept on this machine and sent again when it can be reached.

A finished clip is handed to the web app with one POST (it then reads the clip from disk). If that fails because the
app or the network is down, the clip stays in its folder with a pending.json beside it, and a worker retries every
RETRY_S, oldest first, until it is taken, refused for good, or older than KEEP_S. A restart keeps pending clips.
"""
from __future__ import annotations

import json
import logging
import shutil
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

log = logging.getLogger("vision")

PENDING = "pending.json"
RETRY_S = 30
KEEP_S = 7 * 24 * 3600    # a week offline at most; older clips are deleted so the disk cannot fill up


def deliver(url: str) -> bool | None:
    """Tells the web app a clip is ready. True: taken. False: try again later (app or network down). None: refused
    for good (the camera or clip no longer exists there), so keeping it would not help."""
    try:
        urllib.request.urlopen(urllib.request.Request(url, data=b"", method="POST"), timeout=30).close()
        return True
    except urllib.error.HTTPError as err:
        return False if err.code in (408, 429) or err.code >= 500 else None
    except Exception:
        return False


def keep(clip_dir: Path, url: str) -> None:
    """Marks a clip for sending later."""
    tmp = clip_dir / f"{PENDING}.tmp"
    tmp.write_text(json.dumps({"url": url, "since": datetime.now(timezone.utc).isoformat()}), encoding="utf-8")
    tmp.replace(clip_dir / PENDING)


def pending(root: Path) -> list[tuple[Path, dict]]:
    """Clips waiting to be sent under one output folder, oldest first."""
    out = []
    for marker in root.glob(f"live-*/{PENDING}"):
        try:
            out.append((marker.parent, json.loads(marker.read_text(encoding="utf-8"))))
        except (OSError, ValueError):
            continue
    return sorted(out, key=lambda item: item[1].get("since", ""))


def flush(root: Path) -> int:
    """One pass over the waiting clips. Stops at the first one that still cannot be sent: the app is down, so the
    rest would fail too. Returns how many are still waiting."""
    waiting = pending(root)
    for i, (clip_dir, info) in enumerate(waiting):
        since = datetime.fromisoformat(info["since"]).timestamp() if "since" in info else time.time()
        if time.time() - since > KEEP_S:
            log.warning("outbox: %s waited more than %d days; deleted", clip_dir.name, KEEP_S // 86400)
            shutil.rmtree(clip_dir, ignore_errors=True)
            continue
        result = deliver(info["url"])
        if result is False:
            return len(waiting) - i
        if result:
            (clip_dir / PENDING).unlink(missing_ok=True)
            log.info("outbox: sent %s", clip_dir.name)
        else:
            shutil.rmtree(clip_dir, ignore_errors=True)
    return 0


def start(roots: Callable[[], set[Path]], on_count: Callable[[dict[str, int]], None]) -> None:
    """Runs the retry worker. `roots` gives the output folders to watch; `on_count` gets waiting clips per callback
    address prefix (one per camera), for the live status."""
    def run() -> None:
        while True:
            counts: dict[str, int] = {}
            for root in roots():
                try:
                    flush(root)
                    for _, info in pending(root):
                        prefix = info["url"].rsplit("/", 1)[0]
                        counts[prefix] = counts.get(prefix, 0) + 1
                except Exception:
                    log.exception("outbox pass over %s failed", root)
            on_count(counts)
            time.sleep(RETRY_S)

    threading.Thread(target=run, daemon=True, name="outbox").start()
