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

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'https://backend.test',
}));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    AUTH: { LOGIN: '/auth/login' },
    AGENTS: {
      GET_ALL: '/agents',
      GET_ONE: (id) => `/agents/${id}`,
      GET_CONTEXTS: (id) => `/agents/${id}/contexts`,
      CREATE: '/agents',
      UPDATE: (id) => `/agents/${id}`,
      DELETE: (id) => `/agents/${id}`,
      PUBLISH: (id) => `/agents/${id}/publish`,
    },
    CHAT: { POST_MESSAGE: (id) => `/agents/${id}/messages` },
    CONVERSATIONS: {
      LIST: '/conversations',
      GET_ONE: (id) => `/conversations/${id}`,
      BY_AGENT: (id) => `/conversations/by-agent/${id}`,
    },
    DISCOVERY: { MODELS: '/discovery/models', TOOLS: '/discovery/tools' },
    DATABASES: { VECTOR: '/db/vector', COLLECTIONS: (id) => `/db/vector/${id}/collections` },
    ML_MODELS: {
      GET_ALL: '/ml/models',
      GET_VERSIONS: (n) => `/ml/models/${n}/versions`,
      PROMOTE: (n) => `/ml/models/${n}/promote`,
      REGISTER: '/ml/models/register',
      DELETE: (n) => `/ml/models/${n}`,
      PREDICT: (n) => `/ml/models/${n}/predict`,
    },
    KEKA: { EMPLOYEES: '/keka/employees' },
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
      STOP: (id) => `/executions/${id}/stop`,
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

  it('calls agent contexts, publish/unpublish, delete and conversation helpers', () => {
    const signal = new AbortController().signal;
    api.getAgentContexts('a1', null, signal);
    api.getAgentContexts('a1', 'conv 1', signal);
    api.deleteAgent('a1');
    api.publishAgent('a1');
    api.unpublishAgent('a1');
    api.getConversationHistory('a1', { page: 2, pageSize: 25, sortBy: 'name', sortDir: 'asc' });
    api.getAgentConversations('a1', { page: 1, pageSize: 10, sortBy: '', sortDir: '' });
    api.getVectorDatabaseCollections('db1');

    expect(apiClientMock.get).toHaveBeenCalledWith('/agents/a1/contexts', { signal });
    expect(apiClientMock.get).toHaveBeenCalledWith('/agents/a1/contexts?conversation_id=conv%201', {
      signal,
    });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/agents/a1');
    expect(apiClientMock.post).toHaveBeenCalledWith('/agents/a1/publish');
    expect(apiClientMock.delete).toHaveBeenCalledWith('/agents/a1/publish');
    expect(apiClientMock.get).toHaveBeenCalledWith(
      '/conversations?agent_id=a1&page=2&page_size=25&sort_by=name&sort_dir=asc'
    );
    expect(apiClientMock.get).toHaveBeenCalledWith(
      '/conversations/by-agent/a1?page=1&page_size=10'
    );
    expect(apiClientMock.get).toHaveBeenCalledWith('/db/vector/db1/collections');
  });

  it('builds flow execution params and handles stop execution', () => {
    api.getFlowExecutions('f1', { limit: 5, offset: 10 });
    api.stopExecution('e1');

    expect(apiClientMock.get).toHaveBeenCalledWith('/flows/f1/executions', {
      params: { debug: false, limit: 5, offset: 10 },
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/executions/e1/stop');
  });

  it('calls ML model registry endpoints', () => {
    api.listModels();
    api.listModels('production');
    api.getModelVersions('m');
    api.promoteModel('m', 'staging', 'production');
    api.registerModel({ name: 'm' });
    api.deleteModel('m');
    api.predictModel('m', 'hello');
    api.predictModel('m', 'hello', 'image', 'staging', { temperature: 1 });
    api.listWorkspaceModels('nb');
    api.listWorkspaceModels('nb', { includeDebug: true });

    expect(apiClientMock.get).toHaveBeenCalledWith('/ml/models');
    expect(apiClientMock.get).toHaveBeenCalledWith('/ml/models?stage=production');
    expect(apiClientMock.get).toHaveBeenCalledWith('/ml/models/m/versions');
    expect(apiClientMock.post).toHaveBeenCalledWith('/ml/models/m/promote', {
      from_stage: 'staging',
      to_stage: 'production',
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/ml/models/register', { name: 'm' });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/ml/models/m');
    expect(apiClientMock.post).toHaveBeenCalledWith('/ml/models/m/predict', {
      input: 'hello',
      input_type: 'text',
      stage: 'production',
    });
    expect(apiClientMock.post).toHaveBeenCalledWith('/ml/models/m/predict', {
      input: 'hello',
      input_type: 'image',
      stage: 'staging',
      task_params: { temperature: 1 },
    });
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/models/workspace-models?notebook_name=nb');
    expect(apiClientMock.get).toHaveBeenCalledWith(
      '/api/v1/models/workspace-models?notebook_name=nb&include_debug=1'
    );
  });

  it('calls notebook CRUD and run lifecycle endpoints', () => {
    const file = new File(['x'], 'nb.ipynb');
    api.listNotebooks();
    api.uploadNotebook(file);
    api.listNotebookRuns();
    api.getNotebookRunView('run 1');
    api.deleteNotebook('n 1');
    api.getNotebookContent('n 1');
    api.updateNotebookContent('n 1', 'content');
    api.createNotebookRun({ notebookId: 'id', notebookName: 'name', runName: 'r' });
    api.finalizeNotebookRun('rid', { status: 'success', durationSeconds: 2, stdout: 'out' });
    api.listNotebookRunsFiltered();
    api.listNotebookRunsFiltered({ notebookId: 'nid', includeChildren: true, limit: 5 });
    api.getNotebookRunDetail('rid');
    api.kernelShutdown('nid');
    api.getNotebookAIModels();

    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/list');
    expect(apiClientMock.post).toHaveBeenCalledWith(
      '/api/v1/notebooks/upload',
      expect.any(FormData),
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs');
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs/run%201/view', {
      responseType: 'text',
    });
    expect(apiClientMock.delete).toHaveBeenCalledWith('/api/v1/notebooks/n%201');
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/n%201/content');
    expect(apiClientMock.put).toHaveBeenCalledWith('/api/v1/notebooks/n%201/content', {
      content: 'content',
    });
    expect(apiClientMock.post).toHaveBeenCalledWith(
      '/api/v1/notebooks/runs',
      expect.objectContaining({ notebook_id: 'id', run_name: 'r', kind: 'run-all' })
    );
    expect(apiClientMock.post).toHaveBeenCalledWith(
      '/api/v1/notebooks/runs/rid/finalize',
      expect.objectContaining({ status: 'success', duration_seconds: 2, stdout: 'out' })
    );
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs');
    expect(apiClientMock.get).toHaveBeenCalledWith(
      '/api/v1/notebooks/runs?notebook_id=nid&include_children=true&limit=5'
    );
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs/rid');
    expect(apiClientMock.delete).toHaveBeenCalledWith('/api/v1/notebooks/nid/kernel');
    expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/search/discovery/models');
  });

  it('builds the notebook stream url with and without a token', () => {
    const noToken = api.buildNotebookStreamUrl({ name: 'n', run_name: 'r' });
    expect(noToken).toContain('https://backend.test/api/v1/notebooks/execute/stream?');
    expect(noToken).toContain('name=n');
    expect(noToken).not.toContain('token=');

    const withToken = api.buildNotebookStreamUrl({
      name: 'n',
      run_name: 'r',
      parameters: { a: 1 },
      token: 'tk',
    });
    expect(withToken).toContain('token=tk');
  });

  it('calls keka employees with and without an email filter', () => {
    api.getKekaEmployees();
    api.getKekaEmployees('a@b.com');
    expect(apiClientMock.get).toHaveBeenCalledWith('/keka/employees');
    expect(apiClientMock.get).toHaveBeenCalledWith('/keka/employees?emails=a%40b.com');
  });
});

// ─── Streaming / fetch-based helpers ──────────────────────────────────────────

const encoder = new TextEncoder();
const streamFromLines = (text) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });

describe('apiService streaming helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('notebookAIGenerate streams chunks then signals done', async () => {
    const body = streamFromLines('data: {"type":"text","chunk":"hi"}\ndata: {"done":true}\n');
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body });

    const onChunk = vi.fn();
    const onDone = vi.fn();
    await api.notebookAIGenerate(
      { prompt: 'p', context: 'c', type: 't', model: 'm', token: 'tk' },
      onChunk,
      onDone
    );

    expect(onChunk).toHaveBeenCalledWith({ type: 'text', chunk: 'hi' });
    expect(onDone).toHaveBeenCalled();
  });

  it('notebookAIGenerate throws when response is not ok', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(
      api.notebookAIGenerate({ prompt: 'p' }, vi.fn(), vi.fn())
    ).rejects.toThrow('AI generate failed: 500');
  });

  it('notebookAIGenerateNotebook streams blocks then done with total', async () => {
    const body = streamFromLines(
      'data: {"block_index":0,"type":"code","content":"x"}\ndata: {"done":true,"total_blocks":3}\n'
    );
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body });

    const onBlock = vi.fn();
    const onDone = vi.fn();
    await api.notebookAIGenerateNotebook({ prompt: 'p', model: 'm', token: 'tk' }, onBlock, onDone);

    expect(onBlock).toHaveBeenCalledWith({ block_index: 0, type: 'code', content: 'x' });
    expect(onDone).toHaveBeenCalledWith(3);
  });

  it('notebookAIGenerateNotebook throws on a bad response', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    await expect(
      api.notebookAIGenerateNotebook({ prompt: 'p' }, vi.fn(), vi.fn())
    ).rejects.toThrow('AI generate-notebook failed: 503');
  });

  it('notebookAICellDiff returns parsed json on success', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ operations: [], explanation: 'e' }),
    });
    const result = await api.notebookAICellDiff({ prompt: 'p', token: 'tk' });
    expect(result).toEqual({ operations: [], explanation: 'e' });
  });

  it('notebookAICellDiff throws with body text on error', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve('bad request'),
    });
    await expect(api.notebookAICellDiff({ prompt: 'p' })).rejects.toThrow(
      'AI cell-diff failed (400): bad request'
    );
  });

  it('kernelExecuteCell streams logs, run_started and done events', async () => {
    const sse = [
      'event: run_started',
      'data: {"run_id":"r1"}',
      '',
      'event: log',
      'data: line one',
      '',
      'event: done',
      'data: {"status":"success"}',
      '',
    ].join('\n');
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body: streamFromLines(sse) });

    const onLog = vi.fn();
    const onDone = vi.fn();
    const onRunStarted = vi.fn();

    await new Promise((resolve) => {
      api.kernelExecuteCell(
        { notebookId: 'nb', source: 's', token: 'tk' },
        onLog,
        (result) => {
          onDone(result);
          resolve();
        },
        onRunStarted
      );
    });

    expect(onRunStarted).toHaveBeenCalledWith('r1');
    expect(onLog).toHaveBeenCalledWith('line one');
    expect(onDone).toHaveBeenCalledWith({ status: 'success' });
  });

  it('kernelExecuteCell reports an error status when response is not ok', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    const result = await new Promise((resolve) => {
      api.kernelExecuteCell({ notebookId: 'nb', source: 's', token: 'tk' }, vi.fn(), resolve);
    });
    expect(result).toEqual({ status: 'error' });
  });

  it('kernelExecuteCell handles an error event in the stream', async () => {
    const sse = ['event: error', 'data: kaboom', ''].join('\n');
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body: streamFromLines(sse) });
    const onLog = vi.fn();
    const result = await new Promise((resolve) => {
      api.kernelExecuteCell({ notebookId: 'nb', source: 's', token: 'tk' }, onLog, resolve);
    });
    expect(onLog).toHaveBeenCalledWith('ERROR: kaboom');
    expect(result).toEqual({ status: 'error' });
  });

  it('kernelExecuteCell cancel function returns a cancelled status', async () => {
    // A stream that never resolves the reader so cancel() drives completion.
    const body = new ReadableStream({ start() {} });
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body });

    const onDone = vi.fn();
    const cancel = api.kernelExecuteCell(
      { notebookId: 'nb', source: 's', token: 'tk' },
      vi.fn(),
      onDone
    );
    cancel();
    expect(onDone).toHaveBeenCalledWith({ status: 'cancelled' });
  });
});
