import { describe, expect, it } from 'vitest';
import { discoveredLabel, guessBrand, parseDiscovery } from './discovery';

describe('parseDiscovery', () => {
  it('keeps valid devices, one per IP, in IP order', () => {
    const out = parseDiscovery({
      devices: [
        { ip: '192.168.18.20', xaddrs: ['http://192.168.18.20/onvif/device_service'], name: 'Gate', hardware: 'DS-2CD2143' },
        { ip: '192.168.18.3', xaddrs: [], name: null, hardware: null },
        { ip: '192.168.18.20', xaddrs: [], name: 'Duplicate', hardware: null },
      ],
    });
    expect(out.map((d) => d.ip)).toEqual(['192.168.18.3', '192.168.18.20']);
    expect(out[1]).toEqual({ ip: '192.168.18.20', xaddrs: ['http://192.168.18.20/onvif/device_service'], name: 'Gate', hardware: 'DS-2CD2143' });
  });

  it('drops malformed entries and fields', () => {
    const out = parseDiscovery({
      devices: [null, 'x', { ip: '999.1.1.1' }, { ip: 'evil.example' }, { ip: '10.0.0.9', xaddrs: ['javascript:alert(1)', 7], name: '  ', hardware: 12 }],
    });
    expect(out).toEqual([{ ip: '10.0.0.9', xaddrs: [], name: null, hardware: null }]);
  });

  it('reads anything else as no devices', () => {
    expect(parseDiscovery(undefined)).toEqual([]);
    expect(parseDiscovery({ devices: 'none' })).toEqual([]);
  });
});

describe('discoveredLabel', () => {
  it('names a device by its name and model, else its address', () => {
    expect(discoveredLabel({ ip: '10.0.0.2', xaddrs: [], name: 'Gate', hardware: 'DS-2CD2143' })).toBe('Gate · DS-2CD2143 (10.0.0.2)');
    expect(discoveredLabel({ ip: '10.0.0.2', xaddrs: [], name: null, hardware: null })).toBe('10.0.0.2');
  });
});

describe('guessBrand', () => {
  const device = (name: string | null, hardware: string | null) => ({ ip: '10.0.0.2', xaddrs: [], name, hardware });
  it('recognises the make from the name or the model', () => {
    expect(guessBrand(device('HIKVISION DS-7608', 'DS-7608NI-K2'))).toBe('hikvision');
    expect(guessBrand(device(null, 'DS-2CD2143G2-I'))).toBe('hikvision');
    expect(guessBrand(device('CP PLUS NVR', null))).toBe('dahua');
    expect(guessBrand(device('Gate', 'DH-IPC-HFW2431S'))).toBe('dahua');
    expect(guessBrand(device('Gate', 'IPC-1234'))).toBeNull();
  });
});
