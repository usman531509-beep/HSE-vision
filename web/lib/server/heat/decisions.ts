/* Briefing decisions in the heat database. Server-only. */
import type { Decision, DecisionList, DecisionRecord } from '../../heat/decisions';
import { heatDb, isPersistent, type Row } from './db';

/** Decisions for plans from `fromDate` (YYYY-MM-DD) on. Keys start with the date, so a string range is a date range. */
export function listDecisions(fromDate: string): DecisionList {
  const rows = heatDb().prepare('SELECT id, decision, decided_at FROM decisions WHERE id >= ? ORDER BY id').all(fromDate) as Row[];
  const decisions: Record<string, DecisionRecord> = {};
  for (const r of rows) decisions[String(r.id)] = { decision: String(r.decision) as Decision, at: String(r.decided_at) };
  return { decisions, persistent: isPersistent() };
}

export function setDecision(id: string, decision: Decision, at: string = new Date().toISOString()): DecisionRecord {
  heatDb()
    .prepare('INSERT INTO decisions (id, decision, decided_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET decision = excluded.decision, decided_at = excluded.decided_at')
    .run(id, decision, at);
  return { decision, at };
}
