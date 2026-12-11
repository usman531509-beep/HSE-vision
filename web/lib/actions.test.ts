import { describe, expect, it } from 'vitest';
import { actionInput, dayFrom, isLate, LAST_STAGE, stageInput, suggestAction } from './actions';

describe('follow-up actions', () => {
  it('suggests a fix and a team from the incident type', () => {
    expect(suggestAction('possible_missing_ppe', 'Dock 1')).toEqual({ title: 'Remind the team to wear their safety gear at Dock 1', owner: 'Floor team' });
    expect(suggestAction('vehicle_in_walkway', '').title).toBe('Keep vehicles out of the walkway');
  });

  it('falls back to the type name for a type it has no words for', () => {
    expect(suggestAction('unknown_rule' as never, 'Yard')).toEqual({ title: 'Find out why "unknown rule" happened at Yard and stop it', owner: 'HSE officer' });
  });

  it('counts days in local time across a month end', () => {
    expect(dayFrom(new Date(2026, 11, 30), 3)).toBe('2027-01-02');
  });

  it('is late only when past due and not done', () => {
    expect(isLate({ due: '2026-12-10', stage: 0 }, '2026-12-11')).toBe(true);
    expect(isLate({ due: '2026-12-10', stage: LAST_STAGE }, '2026-12-11')).toBe(false);
    expect(isLate({ due: '2026-12-11', stage: 0 }, '2026-12-11')).toBe(false);
  });

  it('checks what the form sends', () => {
    expect(actionInput.safeParse({ incidentId: 3, title: '  Fix it ', owner: 'Maintenance', due: '2026-12-14' }).data?.title).toBe('Fix it');
    expect(actionInput.safeParse({ incidentId: 3, title: 'Fix it', owner: 'Everyone', due: '2026-12-14' }).success).toBe(false);
    expect(actionInput.safeParse({ incidentId: 3, title: ' ', owner: 'Maintenance', due: '2026-12-14' }).success).toBe(false);
    expect(stageInput.safeParse({ stage: LAST_STAGE + 1 }).success).toBe(false);
  });
});
