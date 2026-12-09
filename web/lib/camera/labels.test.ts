import { describe, expect, it } from 'vitest';
import { CORE_EVENT_TYPES, EVENT_TYPES, eventDef, isEventType, ruleOf, ZONE_KINDS, zoneEvents, zoneKindDef } from './labels';

describe('event types and area kinds from the core and the packs in use', () => {
  it('lists the core types first, then the packs\'', () => {
    expect(EVENT_TYPES.slice(0, CORE_EVENT_TYPES.length)).toEqual(['restricted_zone_entry', 'possible_missing_ppe', 'vehicle_in_walkway']);
    expect(ZONE_KINDS[0]).toBe('restricted');
    expect(zoneKindDef('restricted').entry).toBe('restricted_zone_entry');
  });

  it('shows a stored type or kind no pack in use knows by its name, without failing', () => {
    expect(isEventType('retired_rule')).toBe(false);
    expect(isEventType('toString')).toBe(false);
    expect(eventDef('retired_rule')).toEqual({ label: 'retired rule', short: 'retired rule', tone: 'off', severity: 'medium' });
    expect(zoneKindDef('old_kind')).toMatchObject({ label: 'old kind', tone: 'watch' });
    expect(zoneKindDef('old_kind').entry).toBeUndefined();
  });

  it('words the broken rule from the area or the gear', () => {
    const zones = [{ id: 'z', cameraId: 'C', name: 'Store', kind: 'restricted' as const, points: [] }];
    expect(ruleOf({ type: 'restricted_zone_entry', zoneId: 'z' }, zones)).toBe('Stay out of Store (restricted area)');
    expect(ruleOf({ type: 'possible_missing_ppe', gear: 'helmet' }, zones)).toBe('Helmet required');
    expect(ruleOf({ type: 'vehicle_in_walkway', zoneId: 'z' }, zones)).toBe('No cars or motorcycles in walkways');
  });

  it('says which events each area kind can raise', () => {
    expect(zoneEvents('restricted')).toEqual(['restricted_zone_entry']);
    expect(zoneEvents('walkway')).toEqual(['vehicle_in_walkway']);
    expect(zoneEvents('old_kind')).toEqual([]);
  });
});
