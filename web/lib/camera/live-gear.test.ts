import { describe, expect, it } from 'vitest';
import { parseLiveGear } from './live-gear';

describe('parseLiveGear', () => {
  it('keeps known gear per person and drops anything malformed', () => {
    expect(parseLiveGear([
      { person: 3, name: 'P2', worn: ['vest'], missing: ['helmet', 'goggles'] },
      { person: 'x', worn: [] }, null, { person: 4 },
    ])).toEqual([{ person: 3, name: 'P2', worn: ['vest'], missing: ['helmet'] }, { person: 4, name: 'person 4', worn: [], missing: [] }]);
    expect(parseLiveGear(undefined)).toEqual([]);
  });
});
