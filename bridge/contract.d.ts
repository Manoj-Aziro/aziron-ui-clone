/**
 * Bridge Contract — Local Node bridge ↔ Studio UI  (LOCKED at P0, 2026-06-15)
 *
 * The local desktop bridge exposes the EXACT session contract the Canvas Studio UI already
 * consumes from the cloud Pulse backend, so a local-workspace session renders identically to a
 * pod-hosted one. Verified against the live UI:
 *   - SSE frames are NAMED `timeline` events; data = { events, count } (the FULL list each frame,
 *     merged by id). ChatSlice.jsx:181-184.
 *   - getBackendBaseUrl() is GLOBAL — every API call (auth, models, …) flows through whatever it
 *     returns. Therefore the bridge is a LOCAL PROXY: it forwards everything to the real cloud
 *     backend (UPSTREAM) EXCEPT the canvas/session endpoints below, which it serves locally.
 */

export type SessionStatus = 'pending' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

/** GET /api/v1/pulse/sessions/{id} → Session (raw JSON, no envelope; request() returns response.json()) */
export interface Session {
  id: string;
  session_type: 'canvas';
  status: SessionStatus;
  title?: string;
  branch_name?: string;
  created_at?: string;
  updated_at?: string;
  message?: string;
  /** app endpoint for the preview proxy; pod_name 'local' + the local app port */
  metadata?: { app?: { pod_name: string; port: number; host?: string } };
}

/** One timeline event. The UI (src/lib/pulseTimeline.js) parses event_type + message + metadata. */
export interface SessionEvent {
  id: string;
  session_id: string;
  event_type: string; // see EVENT_TYPES
  status?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  /** prose reasoning, OR a JSON tool payload the UI parses (tool/tool_calls/toolName, diff, todos…) */
  message?: string;
  metadata?: { files?: string[]; files_total?: number; files_tag?: string; details?: string[] };
  occurred_at?: string;
  created_at?: string;
}

/** The canonical event_type vocabulary the timeline renders (open union for extensibility). */
export type EventType =
  | 'session.created'
  | 'runner.claimed'
  | 'agent.taskStarted'
  | 'agent.reasoning'
  | 'agent.toolCall' // message = {tool:'read_file'|'apply_diff'|'write_to_file'|'update_todo_list'|'execute_command'|...}
  | 'attempt_completion'
  | 'agent.taskCompleted'
  | string;

/** GET /api/v1/pulse/sessions/{id}/app/status */
export interface AppStatus {
  ready: boolean;
  state: 'provisioning' | 'preparing' | 'paused' | 'ready';
  pod_name?: string;
  port?: number;
}

/**
 * Endpoints the bridge serves LOCALLY (everything else proxies to UPSTREAM):
 *
 *  POST /api/v1/pulse/canvas/projects                      { prompt, model }      → CanvasProject {id,…}
 *  GET  /api/v1/pulse/canvas/projects/{id}                                        → CanvasProject
 *  POST /api/v1/pulse/canvas/projects/{id}/sessions        { task, model, … }     → Session (creates + starts a local session)
 *  GET  /api/v1/pulse/sessions/{id}                                               → Session
 *  GET  /api/v1/pulse/sessions/{id}/events?limit=2000                             → { events: SessionEvent[], count }
 *  GET  /api/v1/pulse/sessions/{id}/events/stream?token=…  (SSE)                  → `event: timeline` frames, data { events, count }
 *  GET  /api/v1/pulse/sessions/{id}/app/status                                    → AppStatus
 *  ANY  /api/v1/pulse/sessions/{id}/app/*                                         → reverse-proxy to the local app server (127.0.0.1:<appPort>)
 *  POST /api/v1/pulse/sessions/{id}/steer                 { message }             → 204 (queues the next turn; `__pulse_stop__` ends it)
 */
export interface TimelineFrame {
  events: SessionEvent[];
  count: number;
}
