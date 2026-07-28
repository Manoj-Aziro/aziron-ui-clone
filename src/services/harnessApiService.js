import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

const HARNESS = API_ENDPOINTS.HARNESS;

// harnessApi — thin wrapper over the shared axios instance for the Aziron
// Harness LLM-gateway console (contract: docs/HARNESS_GATEWAY_API.md). Every
// call is a relative path under `/api/v1/harness/...`; the apiClient request
// interceptor routes those to the harness base URL (core server in production,
// the Vite dev proxy → standalone gateway :8090 in development). Each method
// returns `response.data`, mirroring `signalApiService`.
export const harnessApi = {
  // KPIs + 24 hourly buckets
  overview: async () => (await apiClient.get(HARNESS.OVERVIEW)).data,

  // Request ledger, newest first (params: limit, offset, status)
  usage: async (params = {}) => (await apiClient.get(HARNESS.USAGE, { params })).data,

  // Providers — api_key is never returned (has_key badge only)
  providers: async () => (await apiClient.get(HARNESS.PROVIDERS)).data,
  createProvider: async (body) => (await apiClient.post(HARNESS.PROVIDERS, body)).data,
  updateProvider: async (id, body) => (await apiClient.patch(HARNESS.PROVIDER(id), body)).data,
  // Removes the provider AND its credential ladder. 409 while a plan step still
  // routes to it — the fix is to re-point the plan, not to retry.
  deleteProvider: async (id) => (await apiClient.delete(HARNESS.PROVIDER(id))).data,

  // Virtual keys — createKey response includes the full hk_ secret exactly once
  keys: async () => (await apiClient.get(HARNESS.KEYS)).data,
  createKey: async (body) => (await apiClient.post(HARNESS.KEYS, body)).data,
  revokeKey: async (id) => (await apiClient.delete(HARNESS.KEY(id))).data,

  // Plans with their ordered ladder steps — updatePlan PATCHes
  // name/budget_usd_month/rate_rpm and fully replaces steps[] when present.
  plans: async () => (await apiClient.get(HARNESS.PLANS)).data,
  createPlan: async (body) => (await apiClient.post(HARNESS.PLANS, body)).data,
  updatePlan: async (id, body) => (await apiClient.patch(HARNESS.PLAN(id), body)).data,

  // Credential ladder for one provider (harness_provider_keys) — the ordered
  // rungs the gateway walks: CLI seats first, then priority ascending. Secrets
  // are write-only; the list returns has_secret / has_cli_auth badges only.
  providerKeys: async (providerId) => (await apiClient.get(HARNESS.PROVIDER_KEYS(providerId))).data,
  createProviderKey: async (providerId, body) =>
    (await apiClient.post(HARNESS.PROVIDER_KEYS(providerId), body)).data,
  deleteProviderKey: async (keyId) => (await apiClient.delete(HARNESS.PROVIDER_KEY(keyId))).data,

  // Plan -> user/group bindings (opaque Aziron ids).
  planAssignments: async (planId) => (await apiClient.get(HARNESS.PLAN_ASSIGNMENTS(planId))).data,
  createPlanAssignment: async (planId, body) =>
    (await apiClient.post(HARNESS.PLAN_ASSIGNMENTS(planId), body)).data,
  deletePlanAssignment: async (assignmentId) =>
    (await apiClient.delete(HARNESS.PLAN_ASSIGNMENT(assignmentId))).data,

  // Model aliases — the public model names callers request, each mapped to a
  // provider/model with per-1M token pricing and a 24h call rollup. Read-only.
  aliases: async () => (await apiClient.get(HARNESS.ALIASES)).data,

  // MCP + first-party tool registry — org-scoped catalog with live 24h
  // call/cost rollups. createTool registers a new tool in status "pending".
  tools: async () => (await apiClient.get(HARNESS.MCP_TOOLS)).data,
  createTool: async (body) => (await apiClient.post(HARNESS.MCP_TOOLS, body)).data,

  // Aziron Atlas recall-savings passthrough (params: scope). Never fabricated —
  // atlas_ok:false degrades to honest zeros, never fake savings.
  savings: async (params = {}) => (await apiClient.get(HARNESS.SAVINGS, { params })).data,
};

export default harnessApi;
