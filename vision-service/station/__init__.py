"""Petrol-station pack: fuel-tanker unloading and site-safety SOP checks (sop.py) on top of the core vision service.

Kept apart from the core so it can become its own project: the core reaches it only through packs.py, and the service
runs without it (VISION_STATION=off, or this folder removed). Models: export_sop.py, see README "Station pack".
"""
from .pack import StationPack

PACK = StationPack()
