import { describe, expect, it, beforeEach, vi } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(() => 'get-result'),
    post: vi.fn(() => 'post-result'),
    put: vi.fn(() => 'put-result'),
    delete: vi.fn(() => 'delete-result'),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    AUTH: { LOGIN: '/auth/login' },
    AGENTS: {
      GET_ALL: '/agents',
      GET_ONE: (id) => `/agents/${id}`,
      CREATE: '/agents',
      UPDATE: (id) => `/agents/${id}`,
    },
    CHAT: { POST_MESSAGE: (id) => `/agents/${id}/messages` },
    CONVERSATIONS: {
      LIST: '/conversations',
      GET_ONE: (id) => `/conversations/${id}`,
    },
    DISCOVERY: { MODELS: '/discovery/models', TOOLS: '/discovery/tools' },
    DATABASES: { VECTOR: '/db/vector' },
    FLOWS: {
      GET_ALL: '/flows',
      GET_ONE: (id) => `/flows/${id}`,
      GET_EXECUTIONS: (id) => `/flows/${id}/executions`,
      GET_VERSIONS: (id) => `/flows/${id}/versions`,
      GET_VERSION: (id, v) => `/flows/${id}/versions/${v}`,
      CREATE: '/flows',
      UPDATE: (id) => `/flows/${id}`,
      DELETE: (id) => `/flows/${id}`,
      PUBLISH: (id) => `/flows/${id}/publish`,
    },
    MARKETPLACE: {
      LIST: '/marketplace',
      FORK_AGENT: (id) => `/marketplace/agents/${id}/fork`,
      FORK_FLOW: (id) => `/marketplace/flows/${id}/fork`,
      PRECHECK_AGENT: (id) => `/marketplace/${id}/precheck?type=agent`,
      PRECHECK_FLOW: (id) => `/marketplace/${id}/precheck?type=flow`,
    },
    EXECUTIONS: {
      GET_ONE: (id) => `/executions/${id}`,
      GET_CONVERSATION: (id) => `/executions/${id}/conversation`,
    },
    VAULTS: {
      GET_ALL: '/vaults',
      GET_ONE: (k) => `/vaults/${k}`,
      GET_VALUE: (k) => `/vaults/${k}/value`,
      CREATE: '/vaults',
      UPDATE: (k) => `/vaults/${k}`,
      DELETE: (k) => `/vaults/${k}`,
    },
    SETTINGS: {
      API_KEY: {
        KEYS: '/settings/keys',
        PROVIDERS: '/settings/providers',
        ALLOWED_PROVIDERS: '/settings/allowed-providers',
        CREATE_KEY: '/settings/keys/create',
        VALIDATE_PROVIDER_KEY: '/settings/keys/validate',
        DELETE_KEY: (k) => `/settings/keys/${k}`,
        KEY_DETAIL: (k) => `/settings/keys/${k}/detail`,
        GRANT_USER_PERMISSION: '/settings/keys/grant',
        REVOKE_USER_PERMISSION: (k, u) => `/settings/keys/${k}/users/${u}`,
        KEY_ALLOWED_MODELS: (k) => `/settings/keys/${k}/models`,
      },
    },
  },
}));

import * as api from '../apiService';

describe('apiService', () => {
  beforeEach(() => {
    Object.values(apiClientMock).forEach((fn) => fn.mockClear());
  });

  it('calls auth and agent endpoints with expected methods and args', () => {
    const signal = new AbortController().signal;

    expect(api.login({ u: 'a' })).toBe('post-result');
    expect(api.getAgents(signal)).toBe('get-result');
    expect(api.getAgent('a1')).toBe('get-result');
    expect(api.createAgent({ name: 'n' })).toBe('post-result');
    expect(api.updateAgent('a1', { name: 'x' })).toBe('put-result');

    expect(apiClientMock.post).toHaveBeenCalledWith('/auth/login', { u: 'a' }, { skipAuth: true });
    expect(apiClientMock.get).toHaveBeenCalledWith('/agents', { signal });
    expect(apiClientMock.get).toHaveBeenCalledWith('/agents/a1');
    expect(apiClientMock.post).toHaveBeenCalledWith('/agents', { name: 'n' });
    expect(apiClientMock.put).toHaveBeenCalledWith('/agents/a1', { name: 'x' });
  });

  it('calls chat/discovery/database/conversation endpoints', () => {
    api.postMessage('a2', { message: 'hi' });
    api.getConversationHistory();
    api.getConversationDetail('c1');
    api.getDiscoveryModels();
    api.getDiscoveryTools();
    api.getVectorDatabases();

    expect(apiClientMock.post).toHaveBeenCalledWith('/agents/a2/messages', { message: 'hi' });
    expect(apiClientMock.get).toHaveBeenCalledWith('/conversations');
    expect(apiClientMock.get).toHaveBeenCalledWith('/conversations/c1');
    expect(apiClientMock.get).toHaveBeenCalledWith('/discovery/models');
    expect(apiClientMock.get).toHaveBeenCalledWith('/discovery/tools');
    expect(apiClientMock.get).toHaveBeenCalledWith('/db/vector');
  });

  it('calls flow and execution endpoints with params', () => {
    api.getFlows();
    api.getFlow('f1');
    api.getFlowExecutions('f1');
    api.getFlowVersions('f1');
    api.getFlowVersion('f1', 2);
    api.getExecutionDetail('e1');
    api.getExecutionConversation('e1');
    api.createFlow({ name: 'flow' });
    api.updateFlow('f1', { name: 'flow2' });
    api.deleteFlow('f1');
    api.publishFlow('f1', { version_number: '2' });
    api.unpublishFlow('f1');

    expect(apiClientMock.get).toHaveBeenCalledWith('/flows');
    expect(apiClientMock.get).toHaveBeenCalledWith('/flows/f1');
    expect(apiClientMock.get).toHaveBeenCalledWith('/flows/f1/executions', {
      params: { debug: false },
    });
    expect(apiClientMock.get).toHaveBeenCalledWith('/flows/f1/versions');
    expect(apiClientMock.get).toHaveBeenCalledWith('/flows/f1/versions/2');
    expect(apiClientMock.get).toHaveBeenCalledWith('/executions/e1', { params: { debug: true } });
    expect(apiClientMock.get).toHaveBeenCalledWith('/executions/e1/conversation');
    expect(apiClientMock.post).toHaveBeenCalledWith('/flows', { name: 'flow' });
    expect(apiClientMock.put).toHaveBeenCalledWith('/flows/f1', { name: 'flow2' });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/flows/f1');
    expect(apiClientMock.post).toHaveBeenCalledWith('/flows/f1/publish', { version_number: '2' });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/flows/f1/publish');
  });

  it('calls marketplace list and fork endpoints', () => {
    api.getMarketplaceAssets({
      search: 'cv',
      limit: 20,
      offset: 40,
      only: 'agent',
    });
    api.getMarketplaceAssets({ only: 'invalid', search: '   ' });
    api.forkMarketplaceAgent('a10', { name: 'Fork A', description: 'desc' });
    api.forkMarketplaceFlow('f10', { name: 'Fork F' });
    api.precheckMarketplaceAgent('a10', { action: 'execute' });
    api.precheckMarketplaceFlow('f10', { action: 'execute' });

    expect(apiClientMock.get).toHaveBeenCalledWith('/marketplace', {
      params: {
        search: 'cv',
        limit: 20,
        offset: 40,
        only: 'agent',
      },
    });
    expect(apiClientMock.get).toHaveBeenCalledWith('/marketplace', { params: {} });
    expect(apiClientMock.post).toHaveBeenCalledWith('/marketplace/agents/a10/fork', {
      name: 'Fork A',
      description: 'desc',
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/marketplace/flows/f10/fork', {
      name: 'Fork F',
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/marketplace/a10/precheck?type=agent', {
      action: 'execute',
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/marketplace/f10/precheck?type=flow', {
      action: 'execute',
    });
  });

  it('calls vault and settings API key endpoints', () => {
    api.getVaults();
    api.getVault('k1');
    api.getVaultValue('k1');
    api.createVault({ name: 'v' });
    api.updateVault('k1', { value: 'x' });
    api.deleteVault('k1');

    api.getProviderKeys();
    api.getProviders();
    api.getAllowedProviders();
    api.createProviderKey({ provider: 'p' });
    api.validateProviderKey({ provider: 'p' });
    api.deleteProviderKey('k2');
    api.getProviderKey('k2', { params: { include: 'x' } });
    api.grantProviderPermission({ user: 'u' });
    api.deleteProviderPermission('k2', 'u');
    api.getAllowedApiKeyModels('k2');
    api.updateProviderKey({ key: 'k2' });

    expect(apiClientMock.get).toHaveBeenCalledWith('/vaults');
    expect(apiClientMock.get).toHaveBeenCalledWith('/vaults/k1');
    expect(apiClientMock.get).toHaveBeenCalledWith('/vaults/k1/value');
    expect(apiClientMock.post).toHaveBeenCalledWith('/vaults', { name: 'v' });
    expect(apiClientMock.put).toHaveBeenCalledWith('/vaults/k1', { value: 'x' });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/vaults/k1');

    expect(apiClientMock.get).toHaveBeenCalledWith('/settings/keys');
    expect(apiClientMock.get).toHaveBeenCalledWith('/settings/providers');
    expect(apiClientMock.get).toHaveBeenCalledWith('/settings/allowed-providers');
    expect(apiClientMock.post).toHaveBeenCalledWith('/settings/keys/create', { provider: 'p' });
    expect(apiClientMock.post).toHaveBeenCalledWith('/settings/keys/validate', { provider: 'p' });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/settings/keys/k2');
    expect(apiClientMock.get).toHaveBeenCalledWith('/settings/keys/k2/detail', {
      params: { include: 'x' },
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/settings/keys/grant', { user: 'u' });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/settings/keys/k2/users/u');
    expect(apiClientMock.get).toHaveBeenCalledWith('/settings/keys/k2/models');
    expect(apiClientMock.put).toHaveBeenCalledWith('/settings/keys/create', { key: 'k2' });
  });
});
