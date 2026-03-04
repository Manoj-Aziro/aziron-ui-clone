import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

<<<<<<< HEAD
=======
export const mockGetAgents = async () => {
  if (!import.meta.env.DEV) {
    console.warn('[mockGetAgents] Mock agents are only available in development builds.');
    return { data: [] };
  }

  const { MOCK_AGENTS } = await import('./mockAgents');

  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({ data: MOCK_AGENTS });
    }, 600);
  });
};

>>>>>>> d028e683c4b0d4b81aef89873932cc81be20070d
export const login = (data) => {
  return apiClient.post(API_ENDPOINTS.AUTH.LOGIN, data, { skipAuth: true });
};

export const getAgents = () => {
  // Temporarily use mock data
  // return mockGetAgents();
  return apiClient.get(API_ENDPOINTS.AGENTS.GET_ALL);
};

export const getAgent = (agentId) => {
  return apiClient.get(API_ENDPOINTS.AGENTS.GET_ONE(agentId));
};

export const createAgent = (data) => {
  return apiClient.post(API_ENDPOINTS.AGENTS.CREATE, data);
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
// Vaults API
export const getVaults = () => apiClient.get(API_ENDPOINTS.VAULTS.GET_ALL);
export const getVault = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_ONE(key));
export const getVaultValue = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_VALUE(key));
export const createVault = (data) => apiClient.post(API_ENDPOINTS.VAULTS.CREATE, data);
export const updateVault = (key, data) => apiClient.put(API_ENDPOINTS.VAULTS.UPDATE(key), data);
export const deleteVault = (key) => apiClient.delete(API_ENDPOINTS.VAULTS.DELETE(key));

// Admin Settings API
export const getProviderKeys = () => apiClient.get(API_ENDPOINTS.ADMIN.SETTINGS.PROVIDERS.KEYS);

// Fetch AI Providers List
export const getProviders = () => apiClient.get('/api/v1/admin/settings/providers');

// Get allowed providers for current user
export const getAllowedProviders = () => apiClient.get('/api/v1/users/allowed-providers');

// Create Provider API Key
export const createProviderKey = (data) =>
  apiClient.post('/api/v1/admin/settings/providers/key', data);

// validate provider key
export const validateProviderKey = (data) =>
  apiClient.post('/api/v1/admin/settings/providers/key/validate', data);

// Delete provider key by name
export const deleteProviderKey = (keyName) =>
  apiClient.delete(`/api/v1/admin/settings/providers/keys/${encodeURIComponent(keyName)}`);

// Get provider key details by key name
export const getProviderKey = (keyName) =>
  apiClient.get(`/api/v1/admin/settings/providers/keys/${encodeURIComponent(keyName)}`);

// Grant provider permission to a user for a specific API key
export const grantProviderPermission = (data) =>
  apiClient.post('/api/v1/admin/settings/user/provider-permissions', data);

// Delete provider permission for a specific api_key_name and username
export const deleteProviderPermission = (apiKeyName, username) =>
  apiClient.delete(
    `/api/v1/admin/settings/user/provider-permissions/${encodeURIComponent(apiKeyName)}?username=${encodeURIComponent(
      username
    )}`
  );

// Get allowed models for a specific API key
export const getAllowedApiKeyModels = (keyName) =>
  apiClient.get(`/api/v1/users/allowed-apikeys/${encodeURIComponent(keyName)}/models`);

// Update provider key metadata (display name, description, allowed models, etc.)
export const updateProviderKey = (data) =>
  apiClient.put(`/api/v1/admin/settings/providers/key`, data);
