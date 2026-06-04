import { authFetch, getValidAccessToken } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const pulseBaseUrl = () => getBackendBaseUrl().replace(/\/+$/, '');

const pulseUrl = (path) => `${pulseBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

async function request(path, options = {}) {
  const response = await authFetch(pulseUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(payload?.error || `Pulse request failed (${response.status})`);
  }
  return payload;
}

export const pulseApi = {
  dashboard: () => request('/api/v1/pulse/dashboard'),
  inbox: (params = {}) => request(`/api/v1/pulse/inbox?${new URLSearchParams(params)}`),
  createInboxItem: (data) =>
    request('/api/v1/pulse/inbox', { method: 'POST', body: JSON.stringify(data) }),
  sessions: (params = {}) => request(`/api/v1/pulse/sessions?${new URLSearchParams(params)}`),
  session: (id) => request(`/api/v1/pulse/sessions/${id}`),
  sessionEvents: (id) => request(`/api/v1/pulse/sessions/${id}/events`),
  prReview: (id) => request(`/api/v1/pulse/sessions/${id}/pr-review`),
  rca: (id) => request(`/api/v1/pulse/sessions/${id}/rca`),
  fix: (id) => request(`/api/v1/pulse/sessions/${id}/fix`),
  sessionContext: (id) => request(`/api/v1/pulse/sessions/${id}/context`),
  sessionEvidence: (id) => request(`/api/v1/pulse/sessions/${id}/evidence`),
  startPRReview: (data) =>
    request('/api/v1/pulse/sessions/pr-review', { method: 'POST', body: JSON.stringify(data) }),
  retriggerPRReview: (id) =>
    request(`/api/v1/pulse/sessions/${id}/retrigger`, { method: 'POST' }),
  startRCA: (data) =>
    request('/api/v1/pulse/sessions/rca', { method: 'POST', body: JSON.stringify(data) }),
  startFix: (data) =>
    request('/api/v1/pulse/sessions/fix', { method: 'POST', body: JSON.stringify(data) }),
  approvals: (params = {}) => request(`/api/v1/pulse/approvals?${new URLSearchParams(params)}`),
  approve: (id, data = {}) =>
    request(`/api/v1/pulse/approvals/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  reject: (id, data = {}) =>
    request(`/api/v1/pulse/approvals/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  gitConnections: () => request('/api/v1/pulse/git-connections'),
  createGitConnection: (data) =>
    request('/api/v1/pulse/git-connections', { method: 'POST', body: JSON.stringify(data) }),
  createGitConnectionFromAppConnection: (data) =>
    request('/api/v1/pulse/git-connections/from-app-connection', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  rotateGitToken: (id, token) =>
    request(`/api/v1/pulse/git-connections/${id}/rotate-token`, {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  unlinkGitConnection: (id) => request(`/api/v1/pulse/git-connections/${id}`, { method: 'DELETE' }),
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

  // Code Intelligence — powered by BM25 + Qdrant semantic search
  codeSearch: (repoId, query, opts = {}) =>
    request(`/api/v1/pulse/repos/${repoId}/code/search`, {
      method: 'POST',
      body: JSON.stringify({ query, limit: opts.limit || 10, ...opts }),
    }),
  codeSemanticSearch: (repoId, query, opts = {}) =>
    request(`/api/v1/pulse/repos/${repoId}/code/semantic-search`, {
      method: 'POST',
      body: JSON.stringify({ query, limit: opts.limit || 10, ...opts }),
    }),
  codeSymbolLookup: (repoId, symbolName) =>
    request(`/api/v1/pulse/repos/${repoId}/code/symbols/${encodeURIComponent(symbolName)}`),
  codeGetCallers: (repoId, symbolName) =>
    request(`/api/v1/pulse/repos/${repoId}/code/callers/${encodeURIComponent(symbolName)}`),
  codeGetImpact: (repoId, symbols = []) =>
    request(
      `/api/v1/pulse/repos/${repoId}/code/impact?${symbols.map((s) => `symbols=${encodeURIComponent(s)}`).join('&')}`
    ),
};

export const pulseEventsUrl = async (sessionId) => {
  const token = await getValidAccessToken();
  const params = new URLSearchParams({ token });
  return pulseUrl(`/api/v1/pulse/sessions/${sessionId}/events/stream?${params.toString()}`);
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
