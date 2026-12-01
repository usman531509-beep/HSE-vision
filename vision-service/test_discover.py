"""Checks discover.parse on WS-Discovery answers. Run: python test_discover.py (or pytest)."""
from discover import parse

# A Hikvision-style ProbeMatch, trimmed.
MATCH = b"""<?xml version="1.0" encoding="UTF-8"?>
<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing"
 xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
<env:Header><wsa:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/ProbeMatches</wsa:Action></env:Header>
<env:Body><d:ProbeMatches><d:ProbeMatch>
<wsa:EndpointReference><wsa:Address>urn:uuid:4a6f-01</wsa:Address></wsa:EndpointReference>
<d:Types>dn:NetworkVideoTransmitter</d:Types>
<d:Scopes>onvif://www.onvif.org/type/video_encoder onvif://www.onvif.org/name/HIKVISION%20DS-7608 onvif://www.onvif.org/hardware/DS-7608NI-K2</d:Scopes>
<d:XAddrs>http://192.168.18.10/onvif/device_service http://[fe80::1]/onvif/device_service</d:XAddrs>
<d:MetadataVersion>10</d:MetadataVersion>
</d:ProbeMatch></d:ProbeMatches></env:Body></env:Envelope>"""


def test_probe_match() -> None:
    [d] = parse(MATCH, "192.168.18.99")
    assert d["ip"] == "192.168.18.10"   # from the XAddr, not the sender
    assert d["xaddrs"][0] == "http://192.168.18.10/onvif/device_service"
    assert d["name"] == "HIKVISION DS-7608"
    assert d["hardware"] == "DS-7608NI-K2"
    assert d["endpoint"] == "urn:uuid:4a6f-01"


def test_sender_fallback_and_junk() -> None:
    no_xaddr = MATCH.replace(b"http://192.168.18.10/onvif/device_service http://[fe80::1]/onvif/device_service", b"")
    assert parse(no_xaddr, "10.0.0.5")[0]["ip"] == "10.0.0.5"
    assert parse(b"not xml", "10.0.0.5") == []
    assert parse(b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><x>&a;</x>', "10.0.0.5") == []


if __name__ == "__main__":
    test_probe_match()
    test_sender_fallback_and_junk()
    print("discover: ok")
