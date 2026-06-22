// @ts-check
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Reads the JWT token from the saved Playwright auth state (avoids page navigation). */
export function readAuthToken() {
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
    return null;
  }
  return null;
}

export const BACKEND_BASE_URL = (
  process.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '');

/** @type {Record<string, string>} */
export const PROVIDER_TOKEN_DEFAULTS = {
  anthropic: 'anthropic-token-1',
  openai: 'openai-token-1',
};

/**
 * Calls the discovery endpoint and returns the first available provider and model.
 * Falls back to openai/gpt-4o if the endpoint is unreachable.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} token
 * @returns {Promise<{ provider: string, model: string }>}
 */
export async function discoverFirstProviderAndModel(context, token) {
  let provider = 'openai';
  let model = 'gpt-4o';
  const res = await context.request
    .get(`${BACKEND_BASE_URL}/api/v1/search/discovery/models`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    })
    .catch(() => null);
  if (res?.ok()) {
    const discovery = await res.json();
    const data = discovery?.data?.data ?? discovery?.data ?? {};
    const firstProvider = Object.keys(data)[0];
    if (firstProvider) {
      provider = firstProvider;
      const modelList = data[firstProvider]?.[0]?.models ?? [];
      if (modelList.length > 0) model = modelList[0];
    }
  }
  return { provider, model };
}

/**
 * Creates a test agent via the API, handling 409 conflicts by deleting the stale
 * agent (matched by name) and retrying once.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} token
 * @param {Record<string, any>} agentData - must include at least `name`
 * @returns {Promise<{ id: string, name: string }>}
 */
export async function createTestAgent(context, token, agentData) {
  let res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
    headers: { Authorization: `Bearer ${token}` },
    data: agentData,
  });

  if (res.status() === 409) {
    const listRes = await context.request.get(`${BACKEND_BASE_URL}/api/v1/agents`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (listRes.ok()) {
      const listBody = await listRes.json();
      const agents = /** @type {any[]} */ (Array.isArray(listBody) ? listBody : (listBody.data ?? []));
      const stale = agents.find((a) => a.name === agentData.name);
      if (stale?.id) {
        await context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${stale.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    }
    res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
      headers: { Authorization: `Bearer ${token}` },
      data: agentData,
    });
  }

  if (!res.ok()) {
    console.warn(`[createTestAgent] Setup skipped — ${res.status()}: ${await res.text()}`);
    return null;
  }
  const body = await res.json();
  return body.data ?? body;
}

const authHeaders = (token) => ({ Authorization: `Bearer ${token}` });

/**
 * Fetches a single agent by id and returns its current server-side state
 * (including the real `status` / `visibility` the backend actually persisted).
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} token
 * @param {string} id
 * @returns {Promise<Record<string, any> | null>}
 */
export async function getAgentById(context, token, id) {
  const res = await context.request
    .get(`${BACKEND_BASE_URL}/api/v1/agents/${id}`, { headers: authHeaders(token) })
    .catch(() => null);
  if (!res || !res.ok()) return null;
  const body = await res.json();
  return body.data ?? body;
}

/**
 * Publishes an agent via the real API (POST /agents/:id/publish).
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} token
 * @param {string} id
 */
export async function publishAgentApi(context, token, id) {
  return context.request.post(`${BACKEND_BASE_URL}/api/v1/agents/${id}/publish`, {
    headers: authHeaders(token),
  });
}

/**
 * Unpublishes an agent via the real API (DELETE /agents/:id/publish).
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} token
 * @param {string} id
 */
export async function unpublishAgentApi(context, token, id) {
  return context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${id}/publish`, {
    headers: authHeaders(token),
  });
}

/**
 * Best-effort delete used in cleanup. Never throws.
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} token
 * @param {string} id
 */
export async function deleteAgentApi(context, token, id) {
  try {
    await context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${id}`, {
      headers: authHeaders(token),
    });
  } catch {
    // Agent may already be gone.
  }
}

/**
 * Standard agent create payload used by the list-view / publish e2e specs.
 * Mirrors the shape the create wizard posts.
 *
 * @param {{ name: string, provider: string, model: string, status?: string, visibility?: string }} opts
 * @returns {Record<string, any>}
 */
export function buildAgentPayload({ name, provider, model, status = 'active', visibility = 'private' }) {
  /** @type {Record<string, any>} */
  const data = {
    name,
    description: `${name} — seeded by automated e2e list-view tests.`,
    provider,
    model,
    config: {
      system_prompt: 'You are a helpful assistant for e2e list-view testing.',
      mcp_tools_enabled: false,
      tool_categories: [],
      quick_prompts: [],
      temperature: 0.7,
      vector_search_enabled: false,
      is_rag: false,
      goal: '',
      handoff: '',
      escalationContact: '',
      max_tokens: 512,
      tool_invocation_mode: 'auto',
      max_tool_calls: 5,
    },
    status,
    visibility,
    metadata: { category: 'recruitment', use_case: 'cv_processing', version: '2.0.0' },
  };
  if (PROVIDER_TOKEN_DEFAULTS[provider]) {
    data.api_token = PROVIDER_TOKEN_DEFAULTS[provider];
  }
  return data;
}
