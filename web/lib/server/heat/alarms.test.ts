import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ALARM_FROM, CLEAR_BELOW, dueLevel, ESCALATION } from '../../heat/alarms';

// An in-memory heat database, and no webhook: messages are only logged.
vi.stubEnv('HEAT_STORAGE', 'readonly');
vi.stubEnv('HEAT_ALERT_WEBHOOK', '');
vi.spyOn(console, 'info').mockImplementation(() => undefined);

let alarms: typeof import('./alarms');
beforeAll(async () => {
  alarms = await import('./alarms');
});

const T0 = Date.parse('2026-12-10T09:00:00Z');
const MIN = 60_000;

describe('dueLevel', () => {
  it('climbs the ladder with time and stops at the top', () => {
    expect(dueLevel(0)).toBe(0);
    expect(dueLevel(ESCALATION[1].afterMs - 1)).toBe(0);
    expect(dueLevel(ESCALATION[1].afterMs)).toBe(1);
    expect(dueLevel(10 * ESCALATION[2].afterMs)).toBe(2);
  });
});

describe('heat alarms', () => {
  it('opens at the alarm line, keeps the peak, escalates until acknowledged, and clears with hysteresis', async () => {
    await alarms.evaluateAlarms({ 'WB-01': ALARM_FROM - 0.1 }, T0);
    expect(alarms.listAlarms(T0).alarms).toHaveLength(0);

    await alarms.evaluateAlarms({ 'WB-01': ALARM_FROM + 0.4 }, T0);
    await alarms.evaluateAlarms({ 'WB-01': ALARM_FROM + 1.1 }, T0 + MIN);
    let [a] = alarms.listAlarms(T0 + MIN).alarms;
    expect(a.peak).toBeCloseTo(ALARM_FROM + 1.1);
    expect(a.notifications.map((n) => n.role)).toEqual([ESCALATION[0].role]);

    await alarms.evaluateAlarms({ 'WB-01': ALARM_FROM + 0.5 }, T0 + 6 * MIN);
    [a] = alarms.listAlarms(T0 + 6 * MIN).alarms;
    expect(a.level).toBe(1);
    expect(a.notifications.map((n) => n.level)).toEqual([0, 1]);

    expect(alarms.ackAlarm(a.id, 'Imran', T0 + 7 * MIN)).toBe('acked');
    expect(alarms.ackAlarm(a.id, 'Imran')).toBe('already');
    await alarms.evaluateAlarms({ 'WB-01': ALARM_FROM + 0.5 }, T0 + 20 * MIN);
    [a] = alarms.listAlarms(T0 + 20 * MIN).alarms;
    expect(a.level).toBe(1);

    // Just under the line is not enough to clear; under CLEAR_BELOW is.
    await alarms.evaluateAlarms({ 'WB-01': ALARM_FROM - 0.1 }, T0 + 21 * MIN);
    expect(alarms.listAlarms(T0 + 21 * MIN).alarms[0].clearedAt).toBeUndefined();
    await alarms.evaluateAlarms({ 'WB-01': CLEAR_BELOW - 0.1 }, T0 + 22 * MIN);
    expect(alarms.listAlarms(T0 + 22 * MIN).alarms[0].clearedAt).toBeDefined();
    expect(alarms.ackAlarm(9999, 'Imran')).toBe('missing');
  });

  it('sends every level that came due at once, in order, when ticks were missed', async () => {
    await alarms.evaluateAlarms({ 'WB-03': ALARM_FROM + 1 }, T0);
    await alarms.evaluateAlarms({ 'WB-03': ALARM_FROM + 1 }, T0 + 30 * MIN);
    const a = alarms.listAlarms(T0 + 30 * MIN).alarms.find((x) => x.sensor === 'WB-03');
    expect(a?.notifications.map((n) => n.level)).toEqual([0, 1, 2]);
  });
});
