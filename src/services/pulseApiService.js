import apiClient, { getValidAccessToken } from '@/lib/apiClient';
import { getPulseBackendBaseUrl } from '@/lib/backendUrl';

const pulseBaseUrl = () => getPulseBackendBaseUrl().replace(/\/+$/, '');

const pulseUrl = (path) => `${pulseBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

const normalizePayload = (data) => {
  if (data == null || data === '') {
    return null;
  }

  if (typeof data === 'string') {
    return { error: data };
  }

  return data;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const fallbackUUID = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });

const createClientRequestId = () => {
  const id = globalThis.crypto?.randomUUID?.();
  return uuidPattern.test(id) ? id : fallbackUUID();
};

const withClientRequestId = (data = {}) => ({
  ...data,
  client_request_id: data?.client_request_id || createClientRequestId(),
});

const idempotencyHeaders = () => ({
  'Idempotency-Key': createClientRequestId(),
});

async function request(path, options = {}) {
  const { body, headers, method = 'GET', ...config } = options;

  try {
    const response = await apiClient({
      ...config,
      baseURL: pulseBaseUrl(),
      preserveBaseURL: true,
      url: path,
      method,
      data: body,
      headers: {
        'Content-Type': 'application/json',
        ...(headers || {}),
      },
    });

    return normalizePayload(response?.data);
  } catch (error) {
    const status = error?.response?.status;
    const payload = normalizePayload(error?.response?.data);
    const message =
      payload?.error ||
      payload?.message ||
      error?.message ||
      `Pulse request failed${status ? ` (${status})` : ''}`;
    const requestError = new Error(message);
    requestError.status = status;
    requestError.payload = payload;
    throw requestError;
  }
}

async function keepaliveRequest(path, options = {}) {
  const response = await fetch(pulseUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      // Non-JSON body (e.g. plain-text proxy/gateway error like "pulse-service unavailable")
      payload = { error: text };
    }
  }
  if (!response.ok) {
    const error = new Error(payload?.error || `Pulse request failed (${response.status})`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export const pulseApi = {
  dashboard: () => request('/api/v1/pulse/dashboard'),
  // PR Review workspace: server-computed dashboard payload + traceability guardrail console.
  prReviewOverview: (range = '7d') =>
    request(`/api/v1/pulse/pr-review/overview?range=${encodeURIComponent(range)}`),
  prReviewTraceability: () => request('/api/v1/pulse/pr-review/traceability'),
  updateTraceabilityMode: (mode) =>
    request('/api/v1/pulse/pr-review/traceability/settings', {
      method: 'PUT',
      body: JSON.stringify({ mode }),
    }),
  createTraceabilityLink: (data) =>
    request('/api/v1/pulse/pr-review/traceability/links', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  inbox: (params = {}) => request(`/api/v1/pulse/inbox?${new URLSearchParams(params)}`),
  search: (params = {}) => request(`/api/v1/pulse/search?${new URLSearchParams(params)}`),
  createInboxItem: (data) =>
    request('/api/v1/pulse/inbox', { method: 'POST', body: JSON.stringify(data) }),
  sessions: (params = {}) => request(`/api/v1/pulse/sessions?${new URLSearchParams(params)}`),
  session: (id) => request(`/api/v1/pulse/sessions/${id}`),
  // Explicit high limit: the backend default (200, latest-N) silently drops the session's
  // EARLIEST steps once an agent run gets chatty — the timeline then appears to "lose"
  // the plan/searches that happened first.
  sessionEvents: (id) => request(`/api/v1/pulse/sessions/${id}/events?limit=2000`),
  prReview: (id) =>
    request(`/api/v1/pulse/sessions/${id}/pr-review`, { skipUnauthorizedLogout: true }),
  sessionFeedback: (id) =>
    request(`/api/v1/pulse/sessions/${encodeURIComponent(id)}/feedback?limit=50`, {
      skipUnauthorizedLogout: true,
    }),
  editorComments: (id) =>
    request(`/api/v1/pulse/sessions/${encodeURIComponent(id)}/editor-comments`),
  editorReviews: (params = {}) =>
    request(`/api/v1/pulse/editor/reviews?${new URLSearchParams(params)}`),
  createEditorToken: (data = {}) =>
    request('/api/v1/pulse/editor/token', { method: 'POST', body: JSON.stringify(data) }),
  resolveEditorComment: (sessionId, commentId) =>
    request(
      `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/editor-comments/${encodeURIComponent(commentId)}/resolve`,
      { method: 'POST' }
    ),
  rca: (id) => request(`/api/v1/pulse/sessions/${id}/rca`),
  fix: (id) => request(`/api/v1/pulse/sessions/${id}/fix`),
  sessionContext: (id) => request(`/api/v1/pulse/sessions/${id}/context`),
  sessionEvidence: (id) => request(`/api/v1/pulse/sessions/${id}/evidence`),
  // Read-only diff of the fix branch vs a source/base branch (file list + unified diffs). Works
  // with the runner/pod down — sourced from GitHub, not the live workspace. Empty 200 before
  // changes. `base` overrides the source branch (default: the repo's default branch).
  getChanges: (id, base) =>
    request(
      `/api/v1/pulse/sessions/${id}/changes${base ? `?base=${encodeURIComponent(base)}` : ''}`
    ),
  // Repo branches for the Changes source-branch picker: { branches: [...] } (default branch first).
  getBranches: (id) => request(`/api/v1/pulse/sessions/${id}/branches`),
  // IDE readiness for lifecycle-gating the embedded editor: { ready, state, pod_name?, port? }.
  getIdeStatus: (id) => request(`/api/v1/pulse/sessions/${id}/ide/status`),
  // Open a PR for the fix branch from the Changes preview. `base_branch` is the target branch
  // (defaults server-side to the repo default). Reuses the fix-completion path.
  raiseFixPR: (id, data = {}) =>
    request(`/api/v1/pulse/sessions/${id}/fix/complete`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  startPRReview: (data) =>
    request('/api/v1/pulse/sessions/pr-review', {
      method: 'POST',
      body: JSON.stringify(withClientRequestId(data)),
    }),
  // Re-run a session. The backend dispatches by session type (PR review / RCA).
  retriggerSession: (id) =>
    request(`/api/v1/pulse/sessions/${id}/retrigger`, {
      method: 'POST',
      headers: idempotencyHeaders(),
    }),
  retriggerPRReview: (id) =>
    request(`/api/v1/pulse/sessions/${id}/retrigger`, {
      method: 'POST',
      headers: idempotencyHeaders(),
    }),
  cancelSession: (id) => request(`/api/v1/pulse/sessions/${id}/cancel`, { method: 'POST' }),
  cancelAllSessions: () => request('/api/v1/pulse/sessions/cancel-all', { method: 'POST' }),
  startRCA: (data) =>
    request('/api/v1/pulse/sessions/rca', {
      method: 'POST',
      body: JSON.stringify(withClientRequestId(data)),
    }),
  startFix: (data) =>
    request('/api/v1/pulse/sessions/fix', { method: 'POST', body: JSON.stringify(data) }),
  startFindingFix: (sessionId, findingId, data = {}) =>
    request(
      `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/findings/${encodeURIComponent(findingId)}/fix`,
      { method: 'POST', body: JSON.stringify(data) }
    ),
  submitFindingFeedback: (sessionId, findingId, data = {}) =>
    request(
      `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/findings/${encodeURIComponent(findingId)}/feedback`,
      { method: 'POST', body: JSON.stringify(data) }
    ),
  // Global Auto Mode (master + PR review / RCA / fix gates). PATCH-style: send only the
  // switches you're changing.
  autonomy: () => request('/api/v1/pulse/autonomy'),
  updateAutonomy: (patch) =>
    request('/api/v1/pulse/autonomy', { method: 'PUT', body: JSON.stringify(patch) }),
  gitConnections: () => request('/api/v1/pulse/git-connections'),
  createGitConnection: (data) =>
    request('/api/v1/pulse/git-connections', { method: 'POST', body: JSON.stringify(data) }),
  createGitConnectionFromAppConnection: (data) =>
    request('/api/v1/pulse/git-connections/from-app-connection', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  createGitConnectionFromGitHubApp: (data) =>
    request('/api/v1/pulse/git-connections/from-github-app', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  // Auto-link the caller's accessible GitHub-App repos (per-user connections); not admin-gated.
  syncGitConnectionsFromGitHubApp: (repositories) =>
    request('/api/v1/pulse/git-connections/sync-github-app', {
      method: 'POST',
      body: JSON.stringify({ repositories }),
    }),
  // Gerrit repo picker — the mirror of the GitHub-App picker. Lists the configured server's projects
  // and links one (provider=gerrit, bot creds from the saved Gerrit config; no per-repo token).
  // email (optional) is the Gerrit email the user entered on the integrations page; it overrides the
  // session email so Gerrit resolves THAT identity's accessible projects via RunAs.
  gerritProjects: (email) =>
    request(`/api/v1/pulse/gerrit/projects${email ? `?email=${encodeURIComponent(email)}` : ''}`),
  createGitConnectionFromGerrit: (data) =>
    request('/api/v1/pulse/git-connections/from-gerrit', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  // Per-user auto-link of the caller's RunAs-accessible Gerrit projects (computed server-side); the
  // analog of syncGitConnectionsFromGitHubApp. Not admin-gated. email (optional) overrides the
  // session email, matching the address used in gerritProjects.
  syncGerritProjects: (email) =>
    request('/api/v1/pulse/git-connections/sync-gerrit', {
      method: 'POST',
      body: JSON.stringify(email ? { email } : {}),
    }),
  rotateGitToken: (id, token) =>
    request(`/api/v1/pulse/git-connections/${id}/rotate-token`, {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  unlinkGitConnection: (id) => request(`/api/v1/pulse/git-connections/${id}`, { method: 'DELETE' }),
  bulkUnlinkGitConnections: (ids) =>
    request('/api/v1/pulse/git-connections/bulk-unlink', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  updateGitConnection: (id, data) =>
    request(`/api/v1/pulse/git-connections/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  gitConnectionBranches: (id) => request(`/api/v1/pulse/git-connections/${id}/branches`),
  // Repo agent skills: the repo's discovered .agents/.claude/.codex/copilot skills and the
  // auto-mapped role→skill assignment (which repo agents power the RCA / UT-QA / PR-review flows).
  gitConnectionSkills: (id) => request(`/api/v1/pulse/git-connections/${id}/skills`),
  refreshGitConnectionSkills: (id) =>
    request(`/api/v1/pulse/git-connections/${id}/skills/refresh`, { method: 'POST' }),
  backfillInbox: (id) =>
    request(`/api/v1/pulse/git-connections/${id}/backfill-inbox`, { method: 'POST' }),
  repoIntelligence: () => request('/api/v1/pulse/repo-intelligence'),
  triggerRepoIndex: (id) =>
    request(`/api/v1/pulse/repo-intelligence/${id}/index`, { method: 'POST' }),
  repoLinks: (params = {}) =>
    request(`/api/v1/pulse/repo-intelligence/links?${new URLSearchParams(params)}`),
  createRepoLink: (data) =>
    request('/api/v1/pulse/repo-intelligence/links', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  repoSuggestions: (params = {}) =>
    request(`/api/v1/pulse/repo-intelligence/suggestions?${new URLSearchParams(params)}`),
  packageDependencies: (params = {}) =>
    request(`/api/v1/pulse/repo-intelligence/dependencies?${new URLSearchParams(params)}`),
  approveRepoSuggestion: (id) =>
    request(`/api/v1/pulse/repo-intelligence/suggestions/${id}/approve`, { method: 'POST' }),
  rejectRepoSuggestion: (id) =>
    request(`/api/v1/pulse/repo-intelligence/suggestions/${id}/reject`, { method: 'POST' }),

  securityOverview: () => request('/api/v1/pulse/security/overview'),
  securityScans: (params = {}) =>
    request(`/api/v1/pulse/security/scans?${new URLSearchParams(params)}`),
  securityScan: (id) => request(`/api/v1/pulse/security/scans/${encodeURIComponent(id)}`),
  startSecurityScan: (data) =>
    request('/api/v1/pulse/security/scans', { method: 'POST', body: JSON.stringify(data) }),
  cancelSecurityScan: (id) =>
    request(`/api/v1/pulse/security/scans/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  securityFindings: (id, params = {}) =>
    request(
      `/api/v1/pulse/security/scans/${encodeURIComponent(id)}/findings?${new URLSearchParams(params)}`
    ),
  securityDefectDojoExport: (id) =>
    request(`/api/v1/pulse/security/scans/${encodeURIComponent(id)}/defectdojo`),
  updateSecurityFinding: (id, data) =>
    request(`/api/v1/pulse/security/findings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  fixSecurityFindings: (data) =>
    request('/api/v1/pulse/security/findings/fix', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Tickets (Jira-like work surface) + the autonomous agent it launches.
  tickets: (params = {}) => request(`/api/v1/pulse/tickets?${new URLSearchParams(params)}`),
  ticket: (id) => request(`/api/v1/pulse/tickets/${id}`),
  createTicket: (data) =>
    request('/api/v1/pulse/tickets', { method: 'POST', body: JSON.stringify(data) }),
  updateTicket: (id, data) =>
    request(`/api/v1/pulse/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  launchTicketFix: (id, data = {}) =>
    request(`/api/v1/pulse/tickets/${id}/launch-fix`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  syncTickets: (data) =>
    request('/api/v1/pulse/tickets/sync', { method: 'POST', body: JSON.stringify(data) }),

  // Pulse-owned test runs. Manual Mode creates these from a connected GitHub PR; Fleet will reuse
  // the same run lifecycle later by setting triggerSource=fleet server-side.
  testRuns: (params = {}) => request(`/api/v1/pulse/test-runs?${new URLSearchParams(params)}`),
  testRun: (id, options = {}) => request(`/api/v1/pulse/test-runs/${id}`, options),
  createTestRun: (data) =>
    request('/api/v1/pulse/test-runs', { method: 'POST', body: JSON.stringify(data) }),
  cancelTestRun: (id) => request(`/api/v1/pulse/test-runs/${id}/cancel`, { method: 'POST' }),
  // Flake Docket T2 write actions + Slice-4 verdict feedback.
  quarantineTest: (repoFullName, testId, reason) =>
    request('/api/v1/pulse/test-control/quarantine', {
      method: 'POST',
      body: JSON.stringify({ repo_full_name: repoFullName, test_id: testId, reason: reason || '' }),
    }),
  releaseQuarantine: (repoFullName, testId) =>
    request('/api/v1/pulse/test-control/quarantine', {
      method: 'DELETE',
      body: JSON.stringify({ repo_full_name: repoFullName, test_id: testId }),
    }),
  rejudgeFlake: (repoFullName, testId) =>
    request('/api/v1/pulse/test-control/flake/rejudge', {
      method: 'POST',
      body: JSON.stringify({ repo_full_name: repoFullName, test_id: testId }),
    }),
  verdictFeedback: (id, verdictCorrect, reason) =>
    request(`/api/v1/pulse/test-runs/${id}/verdict-feedback`, {
      method: 'POST',
      body: JSON.stringify({ verdict_correct: verdictCorrect, reason: reason || '' }),
    }),
  fixFailingTests: (id) =>
    request(`/api/v1/pulse/test-runs/${id}/fix-failing-tests`, { method: 'POST' }),
  raiseCoverage: (id) =>
    request(`/api/v1/pulse/test-runs/${id}/raise-coverage`, { method: 'POST' }),
  // Per-run lens slice (selection | change-graph | signalchain | coverage | flake | risk | code-intel | shadow)
  runLens: (id, lens, options = {}) =>
    request(`/api/v1/pulse/test-runs/${id}/lens/${lens}`, options),
  // Estate-wide lens slice (no run selected) — recent-run rollups + durable signal/cross-repo data.
  testControlLens: (lens) => request(`/api/v1/pulse/test-control/${lens}`),
  // Train the faulty-change risk model from accumulated REAL/FLAKE labels (the "Calibrate" action on
  // the Needs-attention panel). Returns per-repo recall + estate recall; persists risk_model rows.
  calibrateRiskModel: () =>
    request('/api/v1/pulse/test-control/risk-model/calibrate', { method: 'POST' }),
  // Runner fleet + repo coverage (live warm-pool runners + per-repo index/cross-repo posture).
  fleet: () => request('/api/v1/pulse/fleet'),
  // Cross-repo service→repo aliases: map an unrecognized dependency name (e.g. "aziron-server") to a
  // real indexed repo so it stops surfacing as an unlinked blind spot.
  crossRepoAliases: () => request('/api/v1/pulse/cross-repo-aliases'),
  mapCrossRepoAlias: (serviceName, repoFullName) =>
    request('/api/v1/pulse/cross-repo-aliases', {
      method: 'POST',
      body: JSON.stringify({ service_name: serviceName, repo_full_name: repoFullName }),
    }),
  // Test-Control settings persistence (risk budget, rollout mode, notifications).
  testControlSettings: () => request('/api/v1/pulse/test-control/settings'),
  saveTestControlSettings: (settings) =>
    request('/api/v1/pulse/test-control/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),

  startAgent: (data) =>
    request('/api/v1/pulse/sessions/agent', { method: 'POST', body: JSON.stringify(data) }),
  sendSteer: (sessionId, message) =>
    request(`/api/v1/pulse/sessions/${sessionId}/steer`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  // uiHeartbeat pings the backend that the Canvas Studio tab is still open for this session, so the
  // UI-presence reaper does NOT commit + terminate it as abandoned. Best-effort: the caller fires it
  // on an interval while the tab is visible; a failure is ignored (the next tick retries).
  uiHeartbeat: (sessionId, clientId) =>
    request(`/api/v1/pulse/sessions/${sessionId}/ui-heartbeat`, {
      method: 'POST',
      body: JSON.stringify(clientId ? { client_id: clientId } : {}),
    }),

  // leaveCheckpoint enqueues the canvas stop sentinel so the runner checkpoints + pushes the
  // workspace and releases the pod (async, server-side) when the user leaves the studio. Uses a
  // keepalive fetch and reads the token synchronously from storage so it still fires during
  // page unload (beforeunload/pagehide), where authFetch's async token refresh would be cut off.
  leaveCheckpoint: (sessionId, clientId) => {
    try {
      const auth = JSON.parse(window.localStorage.getItem('aziron-auth') || '{}');
      const token = auth?.token;
      const body = {
        message: '__pulse_stop__',
        ...(clientId ? { client_id: clientId } : {}),
      };
      return keepaliveRequest(`/api/v1/pulse/sessions/${sessionId}/steer`, {
        method: 'POST',
        keepalive: true,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      }).catch(() => {});
    } catch {
      return Promise.resolve();
    }
  },

  // Multi-mode flows: the role-mode catalog + flow definition CRUD + run trigger + run/stage status.
  // A flow chains FusionX roles (architect→coder→qa→reviewer) on one shared branch.
  modes: () => request('/api/v1/pulse/modes'),
  flows: () => request('/api/v1/pulse/flows'),
  flow: (id) => request(`/api/v1/pulse/flows/${id}`),
  createFlow: (data) =>
    request('/api/v1/pulse/flows', { method: 'POST', body: JSON.stringify(data) }),
  // Trigger a run on an issue/PR url. Body: { trigger_type, trigger_url, repo_full_name, repo_url, git_connection_id }.
  runFlow: (id, data = {}) =>
    request(`/api/v1/pulse/flows/${id}/run`, { method: 'POST', body: JSON.stringify(data) }),
  flowRuns: (id) => request(`/api/v1/pulse/flows/${id}/runs`),
  // Newest runs across ALL definitions — dashboard recent activity (one row per flow run).
  recentFlowRuns: (limit = 20) => request(`/api/v1/pulse/flow-runs?limit=${limit}`),
  // Flow-run detail: { run, stages: [{ node_id, mode, session_id, status, ... }], repos: [{ repo_full_name, role, pr_url, ... }] }.
  flowRun: (runId) => request(`/api/v1/pulse/flow-runs/${runId}`),
  // Real blast-radius for a flow run, computed by the code-intelligence engine from the run's
  // diff + RCA evidence. Fail-open: 200 with index_status ('ready'|'missing'|'not_configured'|
  // 'no_changes') and empty arrays rather than an error when the repo is unindexed / has no diff.
  // Shape: { repo_full_name, changed_files[], changed_files_source{}, impacted_files[],
  // matched_symbols[], served_routes[], cross_repo_impacts[], unlinked_dependencies[], tests[],
  // max_depth, index_status }.
  flowRunImpact: (runId) => request(`/api/v1/pulse/flows/runs/${runId}/impact`),
  // Cancel the whole RUN (terminal): stops the in-flight stage session AND prevents the
  // orchestrator from dispatching the next stage — not just a stage-session cancel.
  // { keepSession: true } (Canvas "Stop build"): a canvas one-runner run spares its pinned
  // session's pod — the runner aborts the stage, checkpoints, and keeps serving the preview.
  cancelFlowRun: (runId, { keepSession = false } = {}) =>
    request(`/api/v1/pulse/flow-runs/${runId}/cancel`, {
      method: 'POST',
      ...(keepSession ? { body: JSON.stringify({ keep_session: true }) } : {}),
    }),
};

export const pulseEventsUrl = async (sessionId) => {
  const token = await getValidAccessToken();
  const params = new URLSearchParams({ token });
  return pulseUrl(`/api/v1/pulse/sessions/${sessionId}/events/stream?${params.toString()}`);
};

export const securityScanEventsUrl = pulseEventsUrl;

export const pulseTestRunEventsUrl = async (runId, options = {}) => {
  const token = await getValidAccessToken();
  const params = new URLSearchParams({ token });
  if (options.history === false) {
    params.set('history', 'false');
  }
  return pulseUrl(`/api/v1/pulse/test-runs/${runId}/events/stream?${params.toString()}`);
};

export const pulseIndexEventsUrl = async (connectionId, options = {}) => {
  const token = await getValidAccessToken();
  const params = new URLSearchParams({ token });
  if (options.history === false) {
    params.set('history', 'false');
  }
  return pulseUrl(
    `/api/v1/pulse/repo-intelligence/${connectionId}/index/stream?${params.toString()}`
  );
};
