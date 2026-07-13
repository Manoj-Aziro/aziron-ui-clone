import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

// Service wrappers for the super-admin LLM provider/key configuration API.
// Every call returns the raw axios response; callers read `.data`.
// Secrets are never returned by the backend (only has_secret), so nothing here
// echoes plaintext credentials.

const E = API_ENDPOINTS.LLM_PROVIDERS;

const withOrg = (url, orgId) =>
  orgId ? `${url}${url.includes('?') ? '&' : '?'}org_id=${encodeURIComponent(orgId)}` : url;

// --- Providers ---
export const listLlmProviders = (orgId, signal) =>
  apiClient.get(withOrg(E.LIST, orgId), { signal });

export const getLlmProvider = (id) => apiClient.get(E.GET_ONE(id));

export const createLlmProvider = (data) => apiClient.post(E.LIST, data);

export const updateLlmProvider = (id, data) => apiClient.put(E.GET_ONE(id), data);

export const deleteLlmProvider = (id) => apiClient.delete(E.GET_ONE(id));

// --- Per-org network config overlay ---
export const getLlmOrgConfig = (id, orgId) => apiClient.get(E.ORG_CONFIG(id, orgId));

export const upsertLlmOrgConfig = (id, orgId, data) => apiClient.put(E.ORG_CONFIG(id, orgId), data);

export const deleteLlmOrgConfig = (id, orgId) => apiClient.delete(E.ORG_CONFIG(id, orgId));

// --- Keys ---
export const listLlmKeys = (id, orgId, signal) =>
  apiClient.get(withOrg(E.KEYS(id), orgId), { signal });

export const createLlmKey = (id, data) => apiClient.post(E.KEYS(id), data);

export const updateLlmKey = (id, keyId, data) => apiClient.put(E.KEY(id, keyId), data);

export const deleteLlmKey = (id, keyId) => apiClient.delete(E.KEY(id, keyId));

// orders: [{ id, priority }]
export const updateLlmKeyOrder = (id, orders) => apiClient.put(E.KEY_ORDER(id), orders);

// --- Model registry (Phase 2) ---
export const listLlmModels = (id) => apiClient.get(E.MODELS(id));

export const createLlmModel = (id, data) => apiClient.post(E.MODELS(id), data);

export const updateLlmModel = (id, modelId, data) => apiClient.put(E.MODEL(id, modelId), data);

export const deleteLlmModel = (id, modelId) => apiClient.delete(E.MODEL(id, modelId));

// --- Fallback chain (Phase 2) ---
// body: { chain: [providerName...], advance_on: [category...] }
export const setLlmFallbackChain = (id, data) => apiClient.put(E.FALLBACK(id), data);

// --- Status ---
export const getLlmCooldownStatus = () => apiClient.get(E.COOLDOWN_STATUS);

export const getLlmProviderHealth = () => apiClient.get(E.HEALTH);

// --- Plans (key-ladder overlays) ---
const P = API_ENDPOINTS.LLM_PLANS;

export const listLlmPlans = (orgId, signal) => apiClient.get(withOrg(P.LIST, orgId), { signal });

export const createLlmPlan = (data) => apiClient.post(P.LIST, data);

export const updateLlmPlan = (planId, data) => apiClient.put(P.GET_ONE(planId), data);

export const deleteLlmPlan = (planId) => apiClient.delete(P.GET_ONE(planId));

export const listLlmPlanKeys = (planId) => apiClient.get(P.KEYS(planId));

// orders: [{ key_id, priority }] — full replace of the plan's key overlay.
export const setLlmPlanKeys = (planId, orders) => apiClient.put(P.KEYS(planId), orders);

export const listLlmPlanAssignments = (planId) => apiClient.get(P.ASSIGNMENTS(planId));

// All assignments across the org's plans — powers "currently on plan X" hints.
export const listAllLlmPlanAssignments = (orgId) =>
  apiClient.get(withOrg(P.ASSIGNMENTS_ALL, orgId));

// data: { user_id } XOR { group_id }
export const createLlmPlanAssignment = (planId, data) =>
  apiClient.post(P.ASSIGNMENTS(planId), data);

export const deleteLlmPlanAssignment = (planId, assignmentId) =>
  apiClient.delete(P.ASSIGNMENT(planId, assignmentId));

export const resolveLlmPlan = (orgId, userId) =>
  apiClient.get(
    `${P.RESOLVE}?org_id=${encodeURIComponent(orgId)}&user_id=${encodeURIComponent(userId || '')}`
  );
