"""Checks how one tracked YOLO result is split into people and objects (FR-B1). Run: python test_objects.py (or pytest)."""
from types import SimpleNamespace

import torch

import pipeline


def _result(rows: list[tuple]) -> SimpleNamespace:
    """A stand-in for an ultralytics result: rows of (x1, y1, x2, y2, track id, conf, COCO class)."""
    t = torch.tensor(rows, dtype=torch.float32)
    return SimpleNamespace(boxes=SimpleNamespace(xyxy=t[:, :4], id=t[:, 4], conf=t[:, 5], cls=t[:, 6]))


def test_split_boxes() -> None:
    people, objects = pipeline.split_boxes(_result([(10, 20, 50, 120, 1, 0.9, 0), (100, 100, 300, 200, 2, 0.8, 2),
                                                    (5, 5, 25, 45, 3, 0.6, 39), (0, 0, 9, 9, 4, 0.7, 56)]))
    assert people == [[1, 10, 20, 40, 100, 0.9]]
    assert objects == [[2, 100, 100, 200, 100, 0.8, "car"], [3, 5, 5, 20, 40, 0.6, "bottle"]]   # chair (56) ignored


def test_objects_result_drops_flicker() -> None:
    steady = [[2, 100, 100, 200, 100, 0.8, "car"]]
    raw = [[i / 10, steady + ([[7, 0, 0, 9, 9, 0.9, "bottle"]] if i == 0 else [])] for i in range(pipeline.MIN_SAMPLES)]
    out = pipeline.objects_result(raw, 10)
    assert out["classes"] == ["car", "motorcycle", "bottle"]
    assert all(boxes == [[1, 100, 100, 200, 100, 0.8, "car"]] for _, boxes in out["frames"])


if __name__ == "__main__":
    test_split_boxes()
    test_objects_result_drops_flicker()
    print("objects: ok")
