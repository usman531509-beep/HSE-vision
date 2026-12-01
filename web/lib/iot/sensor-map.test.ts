import { describe, expect, it } from 'vitest';
import { HALL_SENSORS } from './hall';
import { allPoints, existingPoint, INDUSTRIES, newSensor, READ_VIA, RULES } from './sensor-map';

const known = (code: string) => Boolean(existingPoint(code) || newSensor(code));

describe('sensor data map', () => {
  it('uses only point codes from the two catalogues', () => {
    const codes = [
      ...INDUSTRIES.flatMap(allPoints).flatMap((p) => p.codes),
      ...RULES.flatMap((r) => [...r.existing, ...r.added]),
      ...HALL_SENSORS.map((s) => s.code),
    ];
    expect(codes.filter((c) => !known(c))).toEqual([]);
  });

  it('reads every point through a known connection', () => {
    const vias = [...INDUSTRIES.flatMap(allPoints).map((p) => p.via), ...HALL_SENSORS.map((s) => s.via)];
    expect(vias.filter((v) => !READ_VIA[v])).toEqual([]);
  });

  it('gives every point and hall sensor a unique id', () => {
    const ids = INDUSTRIES.flatMap(allPoints).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const tags = HALL_SENSORS.map((s) => s.tag);
    expect(new Set(tags).size).toBe(tags.length);
  });
});
