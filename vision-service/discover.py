"""ONVIF camera discovery (FR-A1): one WS-Discovery probe on the local network, for Camera setup's "Find cameras".

ONVIF cameras, DVRs and NVRs answer a multicast Probe for NetworkVideoTransmitter with a ProbeMatch that holds their
service addresses (XAddrs) and scopes such as their name and hardware model. Standard library only.
The answers come from any device on the network, so they are parsed defensively and treated as untrusted text.
"""
from __future__ import annotations

import ipaddress
import socket
import time
import uuid
import xml.etree.ElementTree as ET
from urllib.parse import unquote, urlparse

MULTICAST = ("239.255.255.250", 3702)
TIMEOUT_S = 3.0
MAX_DEVICES = 64

_NS = {
    "s": "http://www.w3.org/2003/05/soap-envelope",
    "a": "http://schemas.xmlsoap.org/ws/2004/08/addressing",
    "d": "http://schemas.xmlsoap.org/ws/2005/04/discovery",
}
_PROBE = """<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing"
 xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
<s:Header><a:MessageID>uuid:{id}</a:MessageID><a:To s:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</a:To>
<a:Action s:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</a:Action></s:Header>
<s:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></s:Body></s:Envelope>"""

NO_NETWORK = ("Could not search the network. On macOS, allow the app running the analysis service under System Settings → "
              "Privacy & Security → Local Network, then restart it.")


class DiscoveryError(Exception):
    """The probe could not be sent, worded for the person setting cameras up."""


def _scope(scopes: list[str], kind: str) -> str | None:
    """The value of an onvif://www.onvif.org/<kind>/<value> scope, URL-decoded."""
    prefix = f"onvif://www.onvif.org/{kind}/"
    for s in scopes:
        if s.lower().startswith(prefix):
            value = unquote(s[len(prefix):]).replace("_", " ").strip()
            return value[:80] or None
    return None


def _ipv4(text: str | None) -> str | None:
    try:
        return str(ipaddress.IPv4Address(text or ""))
    except ValueError:
        return None


def parse(data: bytes, sender: str) -> list[dict]:
    """The devices in one ProbeMatches answer: [{ip, xaddrs, name, hardware, endpoint}]. Malformed answers give []."""
    # ElementTree has no defence against entity-expansion bombs; ONVIF answers never need a DTD, so refuse any.
    if b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper():
        return []
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        return []
    devices = []
    for match in root.iterfind(".//d:ProbeMatch", _NS):
        xaddrs = [x for x in (match.findtext("d:XAddrs", "", _NS) or "").split() if x.startswith(("http://", "https://"))][:4]
        scopes = (match.findtext("d:Scopes", "", _NS) or "").split()
        # The address the camera says it serves on, else the one the answer came from.
        ip = next((h for h in (_ipv4(urlparse(x).hostname) for x in xaddrs) if h), None) or _ipv4(sender)
        if not ip:
            continue
        devices.append({
            "ip": ip,
            "xaddrs": xaddrs,
            "name": _scope(scopes, "name"),
            "hardware": _scope(scopes, "hardware"),
            "endpoint": (match.findtext("a:EndpointReference/a:Address", "", _NS) or "").strip()[:120] or None,
        })
    return devices


def probe(timeout_s: float = TIMEOUT_S) -> list[dict]:
    """Sends the probe and collects answers for timeout_s seconds. Devices are listed once each, sorted by IP."""
    found: dict[str, dict] = {}
    message = _PROBE.format(id=uuid.uuid4()).encode()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP) as sock:
            sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
            sock.bind(("", 0))
            # Twice: it is UDP, and a probe lost on a busy network would hide every camera.
            for _ in range(2):
                sock.sendto(message, MULTICAST)
            deadline = time.monotonic() + timeout_s
            while len(found) < MAX_DEVICES:
                left = deadline - time.monotonic()
                if left <= 0:
                    break
                sock.settimeout(left)
                try:
                    data, (sender, _) = sock.recvfrom(65535)
                except socket.timeout:
                    break
                for device in parse(data, sender):
                    found.setdefault(device["endpoint"] or device["ip"], device)
    except OSError as err:
        raise DiscoveryError(NO_NETWORK) from err
    return sorted(found.values(), key=lambda d: ipaddress.IPv4Address(d["ip"]))
