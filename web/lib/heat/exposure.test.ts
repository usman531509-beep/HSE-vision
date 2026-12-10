import { describe, expect, it } from 'vitest';
import { CLOTHING_ADJUST, equivalentLoad, limitWbgt, METABOLIC_W, NEW_TO_HEAT_MARGIN } from './exposure';
import { WORK_REST } from './wbgt';

describe('equivalent WBGT (ISO 7243:2017)', () => {
  it('leaves the reference worker unchanged: moderate work, work clothes, acclimatised', () => {
    expect(equivalentLoad(29.4, { workload: 'Moderate' })).toEqual({ wbgt: 29.4, parts: [] });
  });

  it('puts the moderate reference limit where the first work-rest band starts', () => {
    expect(limitWbgt(METABOLIC_W.Moderate, true)).toBeCloseTo(WORK_REST[1].min, 0);
  });

  it('makes heavy work hotter and light work cooler than the reading', () => {
    expect(equivalentLoad(28, { workload: 'Heavy' }).wbgt).toBeCloseTo(29.6, 1);
    expect(equivalentLoad(28, { workload: 'Light' }).wbgt).toBeCloseTo(25.4, 1);
  });

  it('adds the clothing adjustment and names each part, largest first', () => {
    const load = equivalentLoad(28, { workload: 'Heavy', clothing: 'Double-layer coveralls' });
    expect(load.wbgt).toBeCloseTo(28 + 1.6 + CLOTHING_ADJUST['Double-layer coveralls'], 1);
    expect(load.parts.map((p) => p.label)).toEqual(['Double-layer coveralls', 'Heavy work']);
  });

  it('is about 3 °C stricter for a worker new to the heat', () => {
    expect(NEW_TO_HEAT_MARGIN).toBeCloseTo(3.2, 1);
    expect(equivalentLoad(26, { workload: 'Moderate', acclimatised: false }).parts).toEqual([{ label: 'New to the heat', delta: 3.2 }]);
  });
});
