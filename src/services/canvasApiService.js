import { authFetch, getValidAccessToken } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { CANVAS_API_BASE } from '@/constants/canvas-constants';

// Canvas calls travel through the existing Pulse proxy (/api/v1/pulse/* -> aziron-pulse).
const canvasBaseUrl = () => getBackendBaseUrl().replace(/\/+$/, '');

const canvasUrl = (path) => `${canvasBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

async function request(path, options = {}) {
  const response = await authFetch(canvasUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let payload = null;
  let parseError = false;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      parseError = true;
      payload = { error: text };
    }
  }
  if (!response.ok) {
    throw new Error(payload?.error || `Canvas request failed (${response.status})`);
  }
  if (parseError) {
    throw new Error('Canvas request returned a non-JSON response');
  }
  return payload;
}

// Public fetch — used by the published-dashboard page where no auth header is available
// (unauthenticated viewers). Falls back to a plain fetch with no Authorization header.
async function publicRequest(path) {
  const response = await fetch(canvasUrl(path), {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Canvas request failed (${response.status})`);
  }
  return response.json();
}

const projects = `${CANVAS_API_BASE}/projects`;

export const canvasApi = {
  listModels: () => request(`${CANVAS_API_BASE}/models`),
  listProjects: () => request(projects),
  // Published apps the user can access but does not own (deployed apps are org-wide).
  listAccessible: () => request(`${CANVAS_API_BASE}/accessible`),
  createProject: (prompt, model) =>
    request(projects, { method: 'POST', body: JSON.stringify({ prompt, model }) }),
  getProject: (id) => request(`${projects}/${id}`),
  renameProject: (id, name) =>
    request(`${projects}/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  getMessages: (id) => request(`${projects}/${id}/messages`),
  sendMessage: (id, prompt, model) =>
    request(`${projects}/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ prompt, model }),
    }),
  getFiles: (id) => request(`${projects}/${id}/files`),
  getFileContent: (id, path) =>
    request(`${projects}/${id}/files/content?path=${encodeURIComponent(path)}`),
  host: (id) => request(`${projects}/${id}/host`, { method: 'POST' }),
  getHost: (id) => request(`${projects}/${id}/host`),
  publish: (id) => request(`${projects}/${id}/publish`, { method: 'POST' }),
  unpublish: (id) => request(`${projects}/${id}/unpublish`, { method: 'POST' }),
  deleteProject: (id) => request(`${projects}/${id}`, { method: 'DELETE' }),
  // Published dashboards are served from the public router — use an unauthenticated fetch
  // so the shareable URL works for anyone, including visitors without an Aziron account.
  getPublished: (slug) => publicRequest(`${projects}/by-slug/${encodeURIComponent(slug)}`),

  // ── Canvas Studio (agentic builder) ────────────────────────────────────────
  // Starts a FusionX agent session in a warm pod. GitHub-backed projects clone their
  // per-app branch (restoring prior turns); fromVersion restores to a checkpoint tag
  // first. Returns { data: <pulse session> } — data.id is the studio sessionId. 503
  // when the runner pool is disabled.
  startStudioSession: (projectId, { task, model, fromVersion, resume } = {}) =>
    request(`${projects}/${projectId}/sessions`, {
      method: 'POST',
      body: JSON.stringify({
        ...(task ? { task } : {}),
        ...(model ? { model } : {}),
        ...(fromVersion ? { from_version: fromVersion } : {}),
        ...(resume ? { resume: true } : {}),
      }),
    }),
  // GitHub-store versions: every completed turn pushes a checkpoint tag. Returns
  // { data: { bound, repo_full_name, branch, versions: [{ name, tag, sha }] } } —
  // bound:false when the project has no git binding (local-only workspace).
  getVersions: (projectId) => request(`${projects}/${projectId}/versions`),
  // Live app readiness for the studio preview: { ready, state: ready|preparing|paused,
  // pod_name, port }. Polled every 4s until ready.
  getAppStatus: (sessionId) => request(`/api/v1/pulse/sessions/${sessionId}/app/status`),
  // Multi-agent Canvas flow run (PULSE_CANVAS_GO_FLOW_ENABLED): when startStudioSession returns
  // { kind:'flow', flow_run_id, ... } the build runs as a multi-stage flow, not a flat session.
  // Reuses the SAME flow-run detail endpoint the Pulse fix-flow page polls → { run, stages, memory }.
  // Polled every 4s while the run is queued/running (see ChatSlice).
  getFlowRun: (flowRunId) => request(`/api/v1/pulse/flow-runs/${flowRunId}`),
  // Resolves the project's CURRENT flow run on page load/navigation (the start-build response
  // is gone after a reload). → { data: { flow_run_id, status, title } } or { data: null } when
  // the project has no flow run. Lets the studio light up the nested timeline + Memory rail
  // without re-issuing a build.
  getActiveFlowRun: (projectId) => request(`${projects}/${projectId}/flow-run`),

  // ── Try-Next (P4) + Data-sources (P5) ──────────────────────────────────────
  // Short "try next" steers for a built project ({ data: ["Add a region filter", …] }).
  // Generated lazily from the project's manifest; returns [] when nothing is built yet.
  getNextSuggestions: (projectId) => request(`${projects}/${projectId}/next-suggestions`),
  // Static data-source connector catalog ({ data: [{ name, sub, icon, kind, state, hint }] }).
  listConnectors: () => request(`${CANVAS_API_BASE}/connectors`),
  // Configured data sources stored in the project's memory (.fusionx/sources.json) — captured by
  // "Add source" WITHOUT running the agent; the next build reads + wires them.
  getSources: (projectId) => request(`${projects}/${projectId}/sources`),
  addSource: (projectId, source) =>
    request(`${projects}/${projectId}/sources`, { method: 'POST', body: JSON.stringify(source) }),
  deleteSource: (projectId, name) =>
    request(`${projects}/${projectId}/sources/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  // Reads the built app's declarative manifest so the Sources panel can show the REAL
  // declared sources (single source of truth = canvas.routes.json, authored by the agent).
  getManifest: (projectId) =>
    request(
      `${projects}/${projectId}/files/content?path=${encodeURIComponent('canvas.routes.json')}`
    ),
};

// Builds an authenticated preview URL for the live pod app iframe / open-in-new.
// The pod-proxy route (/pulse/{id}/app/*) requires a JWT. Browsers cannot set an
// Authorization header on iframe loads, so the token is appended as ?token=.
// This mirrors the pattern used in PulseIDE.jsx.
export const canvasPreviewUrl = async (previewPath) => {
  if (!previewPath) return null;
  try {
    const token = await getValidAccessToken();
    const base = canvasUrl(previewPath);
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}token=${encodeURIComponent(token)}`;
  } catch {
    // If we can't get a token (e.g. logged out), return the bare URL;
    // the proxy will return 401 which the user can refresh away.
    return canvasUrl(previewPath);
  }
};

// Authed iframe / open-in-new URL for the Canvas Studio live app, served from the
// warm-pool session pod (/api/v1/pulse/sessions/{sid}/app/). Token rides ?token=
// exactly like canvasPreviewUrl / PulseIDE.
export const studioAppUrl = (sessionId) =>
  sessionId ? canvasPreviewUrl(`/api/v1/pulse/sessions/${sessionId}/app/`) : Promise.resolve(null);

// Authed URL for the in-pod code-server IDE of a studio session (opens in a new tab).
export const studioIdeUrl = (sessionId) =>
  sessionId ? canvasPreviewUrl(`/api/v1/pulse/sessions/${sessionId}/ide/`) : Promise.resolve(null);

// Authed URL for the app's DURABLE build served by the shared Canvas runtime
// (/api/v1/canvas/<user>/<project>/) — the finished bundle + live data, independent of any build pod.
// Used to show a reopened/finished project immediately, without spawning a rebuild.
export const studioServedAppUrl = (userId, projectId) =>
  userId && projectId
    ? canvasPreviewUrl(`/api/v1/canvas/${userId}/${projectId}/`)
    : Promise.resolve(null);
