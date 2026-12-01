/* FR-D6: HSE incidents filed from accepted camera events, in the camera database. An incident copies what it needs
   from its event (camera, area, type, text), because events are rebuilt whenever rules change and may disappear;
   the evidence is referenced by video and event id. Server-only. */
import { incidentAction } from '../camera/decisions';
import { eventDef } from '../camera/labels';
import { raisedAt, severityOf } from '../camera/triage';
import type { EventType, Incident, IncidentStatus, ReviewRecord } from '../camera/types';
import { cameraDb, getCamera, getEvent, getVideo, str, type Row } from './camera-db';
import { isShadowRule } from './rule-modes-db';

const toIncident = (r: Row): Incident => ({
  id: Number(r.id), eventId: String(r.event_id), videoId: String(r.video_id), cameraId: String(r.camera_id), area: String(r.area),
  type: String(r.type) as EventType, severity: String(r.severity) as Incident['severity'], title: String(r.title),
  description: String(r.description), status: String(r.status) as IncidentStatus, occurredAt: String(r.occurred_at),
  createdAt: String(r.created_at), updatedAt: String(r.updated_at), decisionUndoneAt: str(r.decision_undone_at),
});

export function listIncidents(): Incident[] {
  return (cameraDb().prepare('SELECT * FROM incidents ORDER BY created_at DESC, id DESC').all() as Row[]).map(toIncident);
}

const byEvent = (eventId: string): Incident | undefined => {
  const r = cameraDb().prepare('SELECT * FROM incidents WHERE event_id = ?').get(eventId) as Row | undefined;
  return r ? toIncident(r) : undefined;
};

/** Brings an event's incident in line with its just-saved decision (see incidentAction). Returns the incident, if any. */
export function syncIncident(eventId: string, rec: ReviewRecord): Incident | undefined {
  const event = getEvent(eventId);
  if (!event) return undefined;
  const existing = byEvent(eventId);
  // The stored event keeps the detected type: that is the rule whose mode counts.
  const action = incidentAction(rec.review, isShadowRule(event.type), existing ?? null);
  const conn = cameraDb();
  const now = new Date().toISOString();
  // A reclassified event is filed as what the reviewer says it is.
  const type = rec.reclass ?? event.type;
  const fields = [type, severityOf(type), eventDef(type).label, event.description] as const;

  if (action === 'create') {
    const camera = getCamera(event.cameraId);
    const occurredAt = new Date(raisedAt(event, getVideo(event.videoId))).toISOString();
    conn.prepare(
      `INSERT INTO incidents (event_id, video_id, camera_id, area, type, severity, title, description, status, occurred_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,'open',?,?,?) ON CONFLICT(event_id) DO NOTHING`,
    ).run(eventId, event.videoId, event.cameraId, camera?.area || camera?.name || '', ...fields, occurredAt, now, now);
  } else if (action === 'refresh') {
    // Accepted again (or reclassified while accepted): same incident, current type, and no longer "undone".
    conn.prepare('UPDATE incidents SET type = ?, severity = ?, title = ?, description = ?, decision_undone_at = NULL WHERE event_id = ?')
      .run(...fields, eventId);
  } else if (action === 'remove') {
    conn.prepare('DELETE FROM incidents WHERE event_id = ?').run(eventId);
  } else if (action === 'keep_undone') {
    conn.prepare('UPDATE incidents SET decision_undone_at = ? WHERE event_id = ?').run(now, eventId);
  }
  return byEvent(eventId);
}

export function setIncidentStatus(id: number, status: IncidentStatus): Incident | undefined {
  cameraDb().prepare('UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?').run(status, new Date().toISOString(), id);
  const r = cameraDb().prepare('SELECT * FROM incidents WHERE id = ?').get(id) as Row | undefined;
  return r ? toIncident(r) : undefined;
}
