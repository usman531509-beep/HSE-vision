"""Checks the cross-camera linking rules with made-up embeddings (no model). Run: python test_areas.py (or pytest)."""
import numpy as np

import areas
from areas import Linker, area_key

RNG = np.random.default_rng(7)


def look(seed: int) -> np.ndarray:
    """A made-up appearance: one random direction per person."""
    v = np.random.default_rng(seed).normal(size=512)
    return v / np.linalg.norm(v)


def seen(base: np.ndarray, noise: float = 0.15) -> np.ndarray:
    """One crop of that person: the appearance plus a little noise (similarity to it about 0.99)."""
    v = base + RNG.normal(size=512) * noise / np.sqrt(512)
    return v / np.linalg.norm(v)


def feed(linker: Linker, camera: str, tid: int, base: np.ndarray, t: float, area: str = "hall", n: int = 4):
    for i in range(n):
        track = linker.update(camera, area, tid, seen(base), t + i * 0.5)
    return track


def test_area_names_match_loosely() -> None:
    assert area_key("  Zone 4 ·  Packing ") == area_key("zone 4 · packing")
    assert area_key("   ") == ""


def test_same_person_on_two_cameras_is_linked() -> None:
    linker = Linker(None)
    a = feed(linker, "CAM 01", 3, look(1), 0)
    b = feed(linker, "CAM 02", 9, look(1), 1)
    assert a.person and a.person == b.person
    assert linker.also_on("CAM 01", 3) == ["CAM 02"]


def test_different_people_and_other_areas_stay_apart() -> None:
    linker = Linker(None)
    a = feed(linker, "CAM 01", 1, look(1), 0)
    b = feed(linker, "CAM 02", 1, look(2), 0)
    c = feed(linker, "CAM 03", 1, look(1), 0, area="yard")
    assert len({a.person, b.person, c.person}) == 3


def test_two_people_on_one_screen_are_never_one_person() -> None:
    linker = Linker(None)
    a = feed(linker, "CAM 01", 1, look(1), 0)
    twin = feed(linker, "CAM 01", 2, look(1), 0)   # looks the same, but is on screen at the same time
    assert a.person != twin.person


def test_two_tracklets_of_one_person_on_screen_together_are_split() -> None:
    linker = Linker(None)
    first = feed(linker, "CAM 01", 1, look(1), 0)
    feed(linker, "CAM 02", 9, look(1), 0)
    # A second tracklet joins while the first is out of view (frames come seconds apart on a busy machine)...
    second = feed(linker, "CAM 01", 2, look(1), 10)
    assert second.person == first.person
    # ...then both are in one frame: one person cannot be twice on one screen.
    linker.seen("CAM 01", [1, 2], 20)
    linker.update("CAM 01", "hall", 2, seen(look(1)), 20)
    assert first.person != second.person
    assert linker.tracks[("CAM 02", 9)].person in {first.person, second.person}


def test_settled_tracklets_are_embedded_less_often() -> None:
    linker = Linker(None)
    for i in range(areas.BANK):
        linker.update("CAM 01", "hall", 1, seen(look(1)), i)
    assert not linker._wants_embedding("CAM 01", 1, areas.BANK)
    assert linker._wants_embedding("CAM 01", 1, areas.BANK - 1 + areas.SETTLED_EVERY_S)
    assert linker._wants_embedding("CAM 01", 2, 0)


def test_unsure_matches_are_not_linked() -> None:
    linker = Linker(None)
    # Two people in the same uniform on CAM 01, then someone like both on CAM 02: no clear winner, so no link.
    uniform = look(5)
    feed(linker, "CAM 01", 1, uniform, 0)
    feed(linker, "CAM 01", 2, uniform, 0)
    c = feed(linker, "CAM 02", 1, uniform, 1)
    owners = {linker.tracks[("CAM 01", 1)].person, linker.tracks[("CAM 01", 2)].person}
    assert c.person not in owners


def test_old_sightings_are_forgotten() -> None:
    linker = Linker(None)
    feed(linker, "CAM 01", 1, look(1), 0)
    linker.expire(areas.LINK_WINDOW_S + 10)
    assert not linker.tracks and not linker.people


def test_views_are_the_best_crop_from_other_cameras() -> None:
    linker = Linker(None)
    for i, score in enumerate([10, 50, 20, 5]):
        linker.update("CAM 02", "hall", 4, seen(look(1)), i, crop=f"crop{score}".encode(), score=score)
    a = feed(linker, "CAM 01", 1, look(1), 3)
    views = linker.views(a.person, "CAM 01")
    assert [(v.camera, v.jpeg) for v in views] == [("CAM 02", b"crop50")]
    assert linker.views(a.person, "CAM 02") == []


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("areas: ok")
