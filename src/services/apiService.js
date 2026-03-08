import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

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
