// @ts-check
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const BACKEND_BASE_URL = (process.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080').replace(
  /\/+$/,
  ''
);

// Pipeline fixtures — override via env to point the e2e at a different repo / issue / PR.
export const PULSE_FIXTURES = {
  gitConnectionId: process.env.E2E_PULSE_GIT_CONNECTION_ID || '149f038d-d306-4e9d-8552-95842fed03fc',
  repoFullName: process.env.E2E_PULSE_REPO || 'MsysTechnologiesllc/Aziron',
  repoUrl: process.env.E2E_PULSE_REPO_URL || 'https://github.com/MsysTechnologiesllc/Aziron.git',
  issueUrl: process.env.E2E_PULSE_ISSUE_URL || 'https://github.com/MsysTechnologiesllc/Aziron/issues/25',
  prNumber: Number(process.env.E2E_PULSE_PR_NUMBER || 317),
};

// Resolve the auth token: prefer PULSE_E2E_TOKEN (a fresh JWT, e.g. from `go run ./cmd/genfreshtoken`),
// else fall back to the saved Playwright storageState (e2e/.auth/user.json).
export function getPulseToken() {
  if (process.env.PULSE_E2E_TOKEN) return process.env.PULSE_E2E_TOKEN.trim();
  try {
    const { origins = [] } = JSON.parse(
      readFileSync(path.join(__dirname, '../.auth/user.json'), 'utf-8')
    );
    for (const { localStorage: ls = [] } of origins) {
      for (const { name, value } of ls) {
        if (name === 'aziron-auth') return JSON.parse(value).token ?? null;
      }
    }
  } catch {
    /* no saved session */
  }
  return null;
}

// Seed localStorage so the SPA boots authenticated with the given token (no UI login needed).
export async function injectPulseAuth(context, token) {
  const blob = JSON.stringify({
    token,
    refreshToken: null,
    expiresAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    user: { id: 'e2e', username: 'e2e', email: 'e2e@aziron.local', role: 'user' },
  });
  await context.addInitScript((value) => {
    globalThis.localStorage.setItem('aziron-auth', value);
  }, blob);
}

async function pulseFetch(request, method, path, token, body) {
  const res = await request.fetch(`${BACKEND_BASE_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: body ? JSON.stringify(body) : undefined,
    timeout: 30000,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { error: text };
  }
  return { status: res.status(), ok: res.ok(), body: json };
}

export const pulseApi = {
  startFix: (request, token, overrides = {}) =>
    pulseFetch(request, 'POST', '/api/v1/pulse/sessions/fix', token, {
      git_connection_id: PULSE_FIXTURES.gitConnectionId,
      issue_url: PULSE_FIXTURES.issueUrl,
      repo_url: PULSE_FIXTURES.repoUrl,
      repo_full_name: PULSE_FIXTURES.repoFullName,
      provision_pod: true,
      ...overrides,
    }),
  startRCA: (request, token, overrides = {}) =>
    pulseFetch(request, 'POST', '/api/v1/pulse/sessions/rca', token, {
      title: 'E2E RCA: SSO_provider not found',
      incident_source: 'github',
      incident_url: PULSE_FIXTURES.issueUrl,
      description: 'Investigate the SSO_provider not found error reported in the linked issue.',
      ...overrides,
    }),
  startPRReview: (request, token, overrides = {}) =>
    pulseFetch(request, 'POST', '/api/v1/pulse/sessions/pr-review', token, {
      repo_full_name: PULSE_FIXTURES.repoFullName,
      pr_number: PULSE_FIXTURES.prNumber,
      force: true,
      ...overrides,
    }),
  session: (request, token, id) =>
    pulseFetch(request, 'GET', `/api/v1/pulse/sessions/${id}`, token),
  flowRun: (request, token, id) =>
    pulseFetch(request, 'GET', `/api/v1/pulse/flow-runs/${id}`, token),
  cancel: (request, token, id) =>
    pulseFetch(request, 'POST', `/api/v1/pulse/sessions/${id}/cancel`, token),
};
