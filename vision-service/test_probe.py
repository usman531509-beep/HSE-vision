"""Checks probe.reason on what ffmpeg prints for common camera mistakes. Run: python test_probe.py (or pytest)."""
from probe import reason


def test_reasons() -> None:
    assert reason("[rtsp @ 0x1] method DESCRIBE failed: 401 Unauthorized\nrtsp://...: Server returned 401 Unauthorized") == "auth"
    assert reason("method DESCRIBE failed: 404 Not Found") == "not_found"
    assert reason("[rtsp @ 0x1] method DESCRIBE failed: 454 Session Not Found") == "not_found"
    assert reason("method DESCRIBE failed: 403 Forbidden") == "forbidden"
    assert reason("Connection to tcp://192.168.1.9:554?timeout=0 failed: Connection refused") == "refused"
    assert reason("Connection to tcp://192.168.1.9:554 failed: Error number -138 occurred: actively refused") == "refused"
    assert reason("Connection to tcp://10.9.9.9:554 failed: Connection timed out") == "unreachable"
    assert reason("Connection to tcp://192.168.1.9:554 failed: No route to host") == "unreachable"
    assert reason("Failed to resolve hostname nvr.local: Name or service not known") == "unknown_host"
    assert reason("rtsp://192.168.1.9:80/x: Invalid data found when processing input") == "not_video"
    assert reason("something nobody has seen before") == "failed"


if __name__ == "__main__":
    test_reasons()
    print("probe: ok")
