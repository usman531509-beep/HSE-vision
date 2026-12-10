/* FR-C4: each use case's mode (live or shadow), in the camera database. Only modes that differ from the type's
   default are stored, so a new event type starts in its default mode (usually live). Server-only. */
import { defaultModeOf, modeOf, type RuleModes } from '../camera/rule-modes';
import type { EventType, RuleMode } from '../camera/types';
import { cameraDb, type Row } from './camera-db';

export function listRuleModes(): RuleModes {
  const out: RuleModes = {};
  for (const r of cameraDb().prepare('SELECT type, mode FROM rule_modes').all() as Row[]) out[String(r.type) as EventType] = String(r.mode) as RuleMode;
  return out;
}

export function setRuleMode(type: EventType, mode: RuleMode): RuleMode {
  if (mode === defaultModeOf(type)) cameraDb().prepare('DELETE FROM rule_modes WHERE type = ?').run(type);
  else cameraDb().prepare('INSERT INTO rule_modes (type, mode) VALUES (?, ?) ON CONFLICT(type) DO UPDATE SET mode = excluded.mode').run(type, mode);
  return mode;
}

export const isShadowRule = (type: EventType): boolean => modeOf(listRuleModes(), type) === 'shadow';
