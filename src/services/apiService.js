import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

export const login = (data) => {
  return apiClient.post(API_ENDPOINTS.AUTH.LOGIN, data, { skipAuth: true });
};

export const getAgents = (signal) => {
  // Temporarily use mock data
  // return mockGetAgents();
  return apiClient.get(API_ENDPOINTS.AGENTS.GET_ALL, { signal });
};

export const getAgent = (agentId) => {
  return apiClient.get(API_ENDPOINTS.AGENTS.GET_ONE(agentId));
};

export const createAgent = (data) => {
  return apiClient.post(API_ENDPOINTS.AGENTS.CREATE, data);
};

export const updateAgent = (agentId, data) => {
  return apiClient.put(API_ENDPOINTS.AGENTS.UPDATE(agentId), data);
};

export const deleteAgent = (agentId) => {
  return apiClient.delete(API_ENDPOINTS.AGENTS.DELETE(agentId));
};

export const publishAgent = (agentId) => {
  return apiClient.post(API_ENDPOINTS.AGENTS.PUBLISH(agentId));
};

export const unpublishAgent = (agentId) => {
  return apiClient.delete(API_ENDPOINTS.AGENTS.PUBLISH(agentId));
};

export const postMessage = (agentId, data) =>
  apiClient.post(API_ENDPOINTS.CHAT.POST_MESSAGE(agentId), data);

export const getConversationHistory = () => apiClient.get(API_ENDPOINTS.CONVERSATIONS.LIST);

export const getConversationDetail = (conversationId) =>
  apiClient.get(API_ENDPOINTS.CONVERSATIONS.GET_ONE(conversationId));

export const getDiscoveryModels = () => apiClient.get(API_ENDPOINTS.DISCOVERY.MODELS);
export const getDiscoveryTools = () => apiClient.get(API_ENDPOINTS.DISCOVERY.TOOLS);
export const getVectorDatabases = () => apiClient.get(API_ENDPOINTS.DATABASES.VECTOR);

export const getFlows = () => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_ALL);
};

export const getFlow = (flowId) => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_ONE(flowId));
};

export const getFlowExecutions = (flowId) => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_EXECUTIONS(flowId), {
    params: { debug: false },
  });
};

export const getFlowVersions = (flowId) => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_VERSIONS(flowId));
};

export const getFlowVersion = (flowId, version) => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_VERSION(flowId, version));
};

export const getExecutionDetail = (executionId) => {
  return apiClient.get(API_ENDPOINTS.EXECUTIONS.GET_ONE(executionId), {
    params: { debug: true },
  });
};

export const getExecutionConversation = (executionId) => {
  return apiClient.get(API_ENDPOINTS.EXECUTIONS.GET_CONVERSATION(executionId));
};

export const createFlow = (data) => {
  return apiClient.post(API_ENDPOINTS.FLOWS.CREATE, data);
};

export const updateFlow = (flowId, data) => {
  return apiClient.put(API_ENDPOINTS.FLOWS.UPDATE(flowId), data);
};

export const deleteFlow = (flowId) => {
  return apiClient.delete(API_ENDPOINTS.FLOWS.DELETE(flowId));
};

export const publishFlow = (flowId, data) => {
  return apiClient.post(API_ENDPOINTS.FLOWS.PUBLISH(flowId), data);
};

export const unpublishFlow = (flowId) => {
  return apiClient.delete(API_ENDPOINTS.FLOWS.PUBLISH(flowId));
};

export const getMarketplaceAssets = ({ search, limit, offset, only } = {}) => {
  const params = {};

  if (typeof search === 'string' && search.trim()) {
    params.search = search.trim();
  }

  if (Number.isFinite(limit)) {
    params.limit = limit;
  }

  if (Number.isFinite(offset)) {
    params.offset = offset;
  }

  if (only === 'agent' || only === 'flows') {
    params.only = only;
  }

  return apiClient.get(API_ENDPOINTS.MARKETPLACE.LIST, { params });
};

export const forkMarketplaceAgent = (agentId, data) => {
  return apiClient.post(API_ENDPOINTS.MARKETPLACE.FORK_AGENT(agentId), data);
};

export const forkMarketplaceFlow = (flowId, data) => {
  return apiClient.post(API_ENDPOINTS.MARKETPLACE.FORK_FLOW(flowId), data);
};
// Vaults API
export const getVaults = () => apiClient.get(API_ENDPOINTS.VAULTS.GET_ALL);
export const getVault = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_ONE(key));
export const getVaultValue = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_VALUE(key));
export const createVault = (data) => apiClient.post(API_ENDPOINTS.VAULTS.CREATE, data);
export const updateVault = (key, data) => apiClient.put(API_ENDPOINTS.VAULTS.UPDATE(key), data);
export const deleteVault = (key) => apiClient.delete(API_ENDPOINTS.VAULTS.DELETE(key));

// Admin Settings API
export const getProviderKeys = () => apiClient.get(API_ENDPOINTS.SETTINGS.API_KEY.KEYS);

// Fetch AI Providers List
export const getProviders = () => apiClient.get(API_ENDPOINTS.SETTINGS.API_KEY.PROVIDERS);

// Get allowed providers for current user
export const getAllowedProviders = () =>
  apiClient.get(API_ENDPOINTS.SETTINGS.API_KEY.ALLOWED_PROVIDERS);

// Create Provider API Key
export const createProviderKey = (data) =>
  apiClient.post(API_ENDPOINTS.SETTINGS.API_KEY.CREATE_KEY, data);

// validate provider key
export const validateProviderKey = (data) =>
  apiClient.post(API_ENDPOINTS.SETTINGS.API_KEY.VALIDATE_PROVIDER_KEY, data);

// Delete provider key by name
export const deleteProviderKey = (keyName) =>
  apiClient.delete(API_ENDPOINTS.SETTINGS.API_KEY.DELETE_KEY(keyName));

// Get provider key details by key name
export const getProviderKey = (keyName, config = {}) =>
  apiClient.get(API_ENDPOINTS.SETTINGS.API_KEY.KEY_DETAIL(keyName), config);

// Grant provider permission to a user for a specific API key
export const grantProviderPermission = (data) =>
  apiClient.post(API_ENDPOINTS.SETTINGS.API_KEY.GRANT_USER_PERMISSION, data);

// Delete provider permission for a specific api_key_name and username
export const deleteProviderPermission = (apiKeyName, username) =>
  apiClient.delete(API_ENDPOINTS.SETTINGS.API_KEY.REVOKE_USER_PERMISSION(apiKeyName, username));

// Get allowed models for a specific API key
export const getAllowedApiKeyModels = (keyName) =>
  apiClient.get(API_ENDPOINTS.SETTINGS.API_KEY.KEY_ALLOWED_MODELS(keyName));

// Update provider key metadata (display name, description, allowed models, etc.)
export const updateProviderKey = (data) =>
  apiClient.put(API_ENDPOINTS.SETTINGS.API_KEY.CREATE_KEY, data);
