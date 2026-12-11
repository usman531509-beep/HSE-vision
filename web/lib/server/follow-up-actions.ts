/* Follow-up actions filed from incidents, in the camera database. An action is removed with its incident
   (ON DELETE CASCADE), which only happens while the incident is still open. Server-only. */
import { LAST_STAGE, type ActionInput, type ActionTeam, type FollowUpAction } from '../actions';
import type { Severity } from '../camera/triage';
import { cameraDb, type Row } from './camera-db';

const SELECT = `SELECT a.*, i.area AS incident_area, i.severity AS incident_severity
  FROM follow_up_actions a JOIN incidents i ON i.id = a.incident_id`;

const toAction = (r: Row): FollowUpAction => ({
  id: Number(r.id), incidentId: Number(r.incident_id), title: String(r.title), owner: String(r.owner) as ActionTeam,
  due: String(r.due), stage: Number(r.stage), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  incidentArea: String(r.incident_area), incidentSeverity: String(r.incident_severity) as Severity,
});

const byId = (id: number): FollowUpAction | undefined => {
  const r = cameraDb().prepare(`${SELECT} WHERE a.id = ?`).get(id) as Row | undefined;
  return r ? toAction(r) : undefined;
};

/** Every action, soonest due first. */
export function listActions(): FollowUpAction[] {
  return (cameraDb().prepare(`${SELECT} ORDER BY a.due, a.id`).all() as Row[]).map(toAction);
}

/** Files an action on an incident; undefined when the incident does not exist. */
export function addAction(input: ActionInput): FollowUpAction | undefined {
  const incident = cameraDb().prepare('SELECT id FROM incidents WHERE id = ?').get(input.incidentId);
  if (!incident) return undefined;
  const now = new Date().toISOString();
  const res = cameraDb().prepare(
    'INSERT INTO follow_up_actions (incident_id, title, owner, due, stage, created_at, updated_at) VALUES (?,?,?,?,0,?,?)',
  ).run(input.incidentId, input.title, input.owner, input.due, now, now);
  return byId(Number(res.lastInsertRowid));
}

export function setActionStage(id: number, stage: number): FollowUpAction | undefined {
  cameraDb().prepare('UPDATE follow_up_actions SET stage = ?, updated_at = ? WHERE id = ?').run(stage, new Date().toISOString(), id);
  return byId(id);
}

/** Real actions not done yet, for the sidebar count. */
export function countOpenActions(): number {
  const r = cameraDb().prepare('SELECT COUNT(*) AS n FROM follow_up_actions WHERE stage < ?').get(LAST_STAGE) as Row;
  return Number(r.n);
}
