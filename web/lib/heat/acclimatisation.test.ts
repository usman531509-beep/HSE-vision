import { describe, expect, it } from 'vitest';
import { acclimStatus, fmtMinutes, stillAcclimatising } from './acclimatisation';
import type { HeatWorker } from './data';

const worker = (plan: HeatWorker['plan'], day: number): HeatWorker => ({ name: 'Test', area: 'Press 3', plan, day });

describe('NIOSH acclimatisation plan', () => {
  it('gives a new worker 20 % of a shift on day 1 and 20 % more each day', () => {
    expect([1, 2, 3, 4, 5].map((d) => acclimStatus(worker('new', d)).share)).toEqual([0.2, 0.4, 0.6, 0.8, 1]);
    expect(acclimStatus(worker('new', 1)).minutes).toBe(96);
  });

  it('brings a returning worker back over four days: 50, 60, 80, 100 %', () => {
    expect([1, 2, 3, 4].map((d) => acclimStatus(worker('returning', d)).share)).toEqual([0.5, 0.6, 0.8, 1]);
  });

  it('counts a worker past the end of the plan as acclimatised, and looks ahead by days', () => {
    expect(acclimStatus(worker('returning', 9)).acclimatised).toBe(true);
    expect(stillAcclimatising([worker('new', 3), worker('returning', 3)], 1)).toEqual([worker('new', 3)]);
  });

  it('formats minutes as hours', () => {
    expect(fmtMinutes(96)).toBe('1 h 36 min');
    expect(fmtMinutes(240)).toBe('4 h');
  });
});
