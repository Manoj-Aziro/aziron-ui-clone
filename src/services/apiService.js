import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';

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

export const getAgentContexts = (agentId, conversationId = null, signal) => {
  const base = API_ENDPOINTS.AGENTS.GET_CONTEXTS(agentId);
  const url = conversationId
    ? `${base}?conversation_id=${encodeURIComponent(conversationId)}`
    : base;
  return apiClient.get(url, { signal });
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

export const getConversationHistory = (
  agentId = null,
  { page = 1, pageSize = 10, sortBy = '', sortDir = '' } = {}
) => {
  const params = new URLSearchParams();
  if (agentId) params.set('agent_id', agentId);
  if (page > 1) params.set('page', page);
  if (pageSize !== 10) params.set('page_size', pageSize);
  if (sortBy) params.set('sort_by', sortBy);
  if (sortDir) params.set('sort_dir', sortDir);
  const qs = params.toString();
  return apiClient.get(
    qs ? `${API_ENDPOINTS.CONVERSATIONS.LIST}?${qs}` : API_ENDPOINTS.CONVERSATIONS.LIST
  );
};

export const getConversationDetail = (conversationId) =>
  apiClient.get(API_ENDPOINTS.CONVERSATIONS.GET_ONE(conversationId));

export const getAgentConversations = (
  agentId,
  { page = 1, pageSize = 10, sortBy = 'updated_at', sortDir = 'desc' } = {}
) => {
  const params = new URLSearchParams({ page, page_size: pageSize });
  if (sortBy) params.set('sort_by', sortBy);
  if (sortDir) params.set('sort_dir', sortDir);
  return apiClient.get(`${API_ENDPOINTS.CONVERSATIONS.BY_AGENT(agentId)}?${params.toString()}`);
};

export const getDiscoveryModels = () => apiClient.get(API_ENDPOINTS.DISCOVERY.MODELS);
export const getDiscoveryTools = () => apiClient.get(API_ENDPOINTS.DISCOVERY.TOOLS);
export const getVectorDatabases = () => apiClient.get(API_ENDPOINTS.DATABASES.VECTOR);
export const getVectorDatabaseCollections = (dbId) =>
  apiClient.get(API_ENDPOINTS.DATABASES.COLLECTIONS(dbId));

export const getFlows = () => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_ALL);
};

export const getFlow = (flowId) => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_ONE(flowId));
};

export const getFlowExecutions = (flowId, { limit, offset } = {}) => {
  const params = { debug: false };
  if (typeof limit === 'number') params.limit = limit;
  if (typeof offset === 'number') params.offset = offset;
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_EXECUTIONS(flowId), {
    params,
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

export const stopExecution = (executionId) => {
  return apiClient.post(API_ENDPOINTS.EXECUTIONS.STOP(executionId));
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

export const listSkills = ({ q = '', sort = '', limit = 20, offset = 0 } = {}) => {
  return apiClient.get(API_ENDPOINTS.SKILLS.GET_ALL, {
    params: {
      q,
      sort,
      limit,
      offset,
    },
  });
};

export const rateSkill = (skillId, data) => {
  return apiClient.post(API_ENDPOINTS.SKILLS.RATE(skillId), data);
};

export const listSkillCollections = () => {
  return apiClient.get(API_ENDPOINTS.SKILLS.COLLECTIONS);
};

export const getSkill = (skillId) => {
  return apiClient.get(API_ENDPOINTS.SKILLS.GET_ONE(skillId));
};

export const resolveSkill = (slug, { version = 'latest' } = {}) => {
  return apiClient.get(API_ENDPOINTS.SKILLS.RESOLVE(slug), { params: { version } });
};

export const createSkill = (data) => {
  return apiClient.post(API_ENDPOINTS.SKILLS.CREATE, data);
};

export const updateSkillMetadata = (skillId, data) => {
  return apiClient.put(API_ENDPOINTS.SKILLS.UPDATE(skillId), data);
};

export const updateSkillFiles = (skillId, data) => {
  return apiClient.put(API_ENDPOINTS.SKILLS.UPDATE_FILES(skillId), data);
};

export const deleteSkill = (skillId) => {
  return apiClient.delete(API_ENDPOINTS.SKILLS.DELETE(skillId));
};

export const releaseSkill = (skillId, data) => {
  return apiClient.post(API_ENDPOINTS.SKILLS.RELEASE(skillId), data);
};

export const lintSkill = (skillId, data) => {
  return apiClient.post(API_ENDPOINTS.SKILLS.LINT(skillId), data);
};

export const listSkillVersions = (skillId) => {
  return apiClient.get(API_ENDPOINTS.SKILLS.GET_VERSIONS(skillId));
};

export const getSkillVersion = (skillId, version) => {
  return apiClient.get(API_ENDPOINTS.SKILLS.GET_VERSION(skillId, version));
};

export const downloadSkillBundle = (skillId, version) => {
  return apiClient.get(API_ENDPOINTS.SKILLS.DOWNLOAD_VERSION(skillId, version), {
    responseType: 'blob',
  });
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

export const precheckMarketplaceAgent = (assetId, data) => {
  return apiClient.post(API_ENDPOINTS.MARKETPLACE.PRECHECK_AGENT(assetId), data);
};

export const precheckMarketplaceFlow = (assetId, data) => {
  return apiClient.post(API_ENDPOINTS.MARKETPLACE.PRECHECK_FLOW(assetId), data);
};
// Vaults API
export const getVaults = () => apiClient.get(API_ENDPOINTS.VAULTS.GET_ALL);
export const getVault = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_ONE(key));
export const getVaultValue = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_VALUE(key));
export const createVault = (data) => apiClient.post(API_ENDPOINTS.VAULTS.CREATE, data);
export const updateVault = (key, data) => apiClient.put(API_ENDPOINTS.VAULTS.UPDATE(key), data);
export const deleteVault = (key) => apiClient.delete(API_ENDPOINTS.VAULTS.DELETE(key));

// ML Model Registry API
export const listModels = (stage) => {
  const params = stage ? `?stage=${encodeURIComponent(stage)}` : '';
  return apiClient.get(`${API_ENDPOINTS.ML_MODELS.GET_ALL}${params}`);
};
export const getModelVersions = (name) => apiClient.get(API_ENDPOINTS.ML_MODELS.GET_VERSIONS(name));
export const promoteModel = (name, fromStage, toStage) =>
  apiClient.post(API_ENDPOINTS.ML_MODELS.PROMOTE(name), {
    from_stage: fromStage,
    to_stage: toStage,
  });

export const registerModel = (data) => apiClient.post(API_ENDPOINTS.ML_MODELS.REGISTER, data);

export const deleteModel = (name) => apiClient.delete(API_ENDPOINTS.ML_MODELS.DELETE(name));

export const predictModel = (
  name,
  input,
  inputType = 'text',
  stage = 'production',
  taskParams = null
) => {
  const body = { input, input_type: inputType, stage };
  if (taskParams) body.task_params = taskParams;
  return apiClient.post(API_ENDPOINTS.ML_MODELS.PREDICT(name), body);
};
export const listWorkspaceModels = (notebookName, options = {}) => {
  const params = new URLSearchParams({ notebook_name: notebookName });
  if (options.includeDebug) {
    params.set('include_debug', '1');
  }
  return apiClient.get(`/api/v1/models/workspace-models?${params.toString()}`);
};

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

// Notebook API
export const listNotebooks = () => apiClient.get('/api/v1/notebooks/list');

export const uploadNotebook = (file) => {
  const form = new FormData();
  form.append('file', file);
  return apiClient.post('/api/v1/notebooks/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const listNotebookRuns = () => apiClient.get('/api/v1/notebooks/runs');

export const getNotebookRunView = (runName) =>
  apiClient.get(`/api/v1/notebooks/runs/${encodeURIComponent(runName)}/view`, {
    responseType: 'text',
  });

export const deleteNotebook = (name) =>
  apiClient.delete(`/api/v1/notebooks/${encodeURIComponent(name)}`);

export const getNotebookContent = (name) =>
  apiClient.get(`/api/v1/notebooks/${encodeURIComponent(name)}/content`);

export const updateNotebookContent = (name, content) =>
  apiClient.put(`/api/v1/notebooks/${encodeURIComponent(name)}/content`, { content });

export const buildNotebookStreamUrl = ({
  name,
  run_name,
  parameters = {},
  timeout_seconds = 120,
  token,
}) => {
  const base = getBackendBaseUrl();
  const params = new URLSearchParams({
    name,
    run_name,
    parameters: JSON.stringify(parameters),
    timeout_seconds,
    ...(token ? { token } : {}),
  });
  return `${base}/api/v1/notebooks/execute/stream?${params}`;
};

// ─── Notebook metadata ───────────────────────────────────────────────────────
// The dedicated /api/v1/notebooks/meta endpoint has been retired. Notebook
// UUIDs are returned directly in the /list response (see listNotebooks above)
// — every row carries `id`, `name`, `size_bytes`, `created_at`, `updated_at`.

// ─── Notebook AI Chat Panel API ───────────────────────────────────────────────

export const getNotebookAIModels = () => apiClient.get('/api/v1/search/discovery/models');

async function readSseDataStream(reader, onData) {
  const decoder = new TextDecoder();
  let buf = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;

      try {
        if (onData(JSON.parse(line.slice(6)))) {
          return true;
        }
      } catch {
        /* ignore malformed SSE lines */
      }
    }
  }

  return false;
}

function handleKernelStreamData(currentEvent, data, { onLog, onRunStarted, finish }) {
  if (currentEvent === 'log') {
    onLog(data);
    return false;
  }

  if (currentEvent === 'run_started') {
    try {
      const parsed = JSON.parse(data);
      if (parsed?.run_id) onRunStarted?.(parsed.run_id);
    } catch {
      /* ignore malformed event */
    }
    return false;
  }

  if (currentEvent === 'done') {
    try {
      finish(JSON.parse(data));
    } catch {
      finish({ status: 'success' });
    }
    return true;
  }

  if (currentEvent === 'error') {
    onLog(`ERROR: ${data}`);
    finish({ status: 'error' });
    return true;
  }

  return false;
}

/**
 * Stream a single block generation from the AI.
 * @param {{ prompt: string, context: string, type: string, model: string, token: string }} params
 * @param {(chunk: { type: string, chunk: string }) => void} onChunk
 * @param {() => void} onDone
 */
export const notebookAIGenerate = async (
  { prompt, context, type, model, token },
  onChunk,
  onDone
) => {
  const base = getBackendBaseUrl();
  const res = await fetch(`${base}/api/v1/notebooks/ai/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, context, type, model }),
  });

  if (!res.ok) {
    throw new Error(`AI generate failed: ${res.status}`);
  }

  const stopped = await readSseDataStream(res.body.getReader(), (parsed) => {
    if (parsed.done) {
      onDone();
      return true;
    }
    onChunk(parsed);
    return false;
  });
  if (stopped) return;

  onDone();
};

/**
 * Stream a full notebook generation from the AI.
 * @param {{ prompt: string, model: string, token: string }} params
 * @param {(block: { block_index: number, type: string, content: string }) => void} onBlock
 * @param {(totalBlocks: number) => void} onDone
 */
export const notebookAIGenerateNotebook = async ({ prompt, model, token }, onBlock, onDone) => {
  const base = getBackendBaseUrl();
  const res = await fetch(`${base}/api/v1/notebooks/ai/generate-notebook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, model }),
  });

  if (!res.ok) {
    throw new Error(`AI generate-notebook failed: ${res.status}`);
  }

  const stopped = await readSseDataStream(res.body.getReader(), (parsed) => {
    if (parsed.done) {
      onDone(parsed.total_blocks ?? 0);
      return true;
    }
    onBlock(parsed);
    return false;
  });
  if (stopped) return;

  onDone(0);
};

/**
 * POST /api/v1/notebooks/ai/cell-diff
 * Returns { operations: [{action, cell_type, content}], explanation }
 */
export const notebookAICellDiff = async ({
  prompt,
  cellSource,
  cellType,
  cellIndex,
  contextCells,
  model,
  token,
}) => {
  const base = getBackendBaseUrl();
  const res = await fetch(`${base}/api/v1/notebooks/ai/cell-diff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      prompt,
      cell_source: cellSource,
      cell_type: cellType,
      cell_index: cellIndex ?? 0,
      context_cells: contextCells,
      model,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`AI cell-diff failed (${res.status}): ${errBody}`);
  }

  return res.json();
};

// ── Notebook Kernel API (persistent kernel — one per notebook) ────────────────

/**
 * Execute a single cell source in the notebook's persistent kernel via SSE.
 *
 * POST /api/v1/notebooks/{notebookId}/kernel/execute/stream
 *
 * The kernel keeps state between calls — only the current cell's source is
 * sent. Variables defined in earlier cells survive as long as the kernel is
 * running.
 *
 * @param {{ notebookId: string, source: string, token: string, timeoutSeconds?: number }} opts
 * @param {(line: string) => void} onLog   called for each output line
 * @param {(result: {status: string}) => void} onDone  called once on completion
 * @returns {() => void}  cancel function — closes the stream immediately
 */
export const kernelExecuteCell = (
  {
    notebookId,
    source,
    token,
    timeoutSeconds = 300,
    cellId = null,
    parentRunId = null,
    notebookUuid = null,
  },
  onLog,
  onDone,
  onRunStarted = null // (runId) => void  — fired when the backend stamps a notebook_runs row
) => {
  const base = getBackendBaseUrl();
  const url = `${base}/api/v1/notebooks/${encodeURIComponent(notebookId)}/kernel/execute/stream`;
  let cancelled = false;
  let reader = null;
  let finished = false;

  const finish = (result) => {
    if (finished) return;
    finished = true;
    onDone(result);
  };

  (async () => {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          source,
          timeout_seconds: timeoutSeconds,
          cell_id: cellId,
          parent_run_id: parentRunId,
          notebook_uuid: notebookUuid,
        }),
      });

      if (!res.ok) {
        finish({ status: 'error' });
        return;
      }

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let currentEvent = 'message';
      const callbacks = { onLog, onRunStarted, finish };

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop(); // keep incomplete last line

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
            continue;
          }

          if (line.startsWith('data: ')) {
            const handled = handleKernelStreamData(currentEvent, line.slice(6), callbacks);
            currentEvent = 'message';
            if (handled) return;
          }
        }
      }

      finish({ status: cancelled ? 'cancelled' : 'success' });
    } catch {
      finish({ status: cancelled ? 'cancelled' : 'error' });
    }
  })();

  return () => {
    cancelled = true;
    finish({ status: 'cancelled' });
    reader?.cancel?.();
  };
};

// ─── Notebook run lifecycle (DB-backed) ──────────────────────────────────────

/** Create a fresh notebook_runs row in 'running' state. Returns { id, run_name, notebook_id }. */
export const createNotebookRun = ({
  notebookId,
  notebookName,
  runName,
  kind = 'run-all',
  parentRunId = null,
  cellId = null,
}) =>
  apiClient.post('/api/v1/notebooks/runs', {
    notebook_id: notebookId,
    notebook_name: notebookName,
    run_name: runName,
    kind,
    parent_run_id: parentRunId,
    cell_id: cellId,
  });

/** Mark a run as terminated. status: 'success' | 'error' | 'cancelled'. */
export const finalizeNotebookRun = (runId, { status, durationSeconds = null, stdout = '' }) =>
  apiClient.post(`/api/v1/notebooks/runs/${encodeURIComponent(runId)}/finalize`, {
    status,
    duration_seconds: durationSeconds,
    stdout,
  });

/** List runs for the org, optionally scoped to a notebook UUID. */
export const listNotebookRunsFiltered = ({
  notebookId = null,
  includeChildren = false,
  limit = 100,
} = {}) => {
  const params = new URLSearchParams();
  if (notebookId) params.set('notebook_id', notebookId);
  if (includeChildren) params.set('include_children', 'true');
  if (limit) params.set('limit', String(limit));
  const qs = params.toString();
  return apiClient.get(`/api/v1/notebooks/runs${qs ? `?${qs}` : ''}`);
};

/** Fetch a single run with its child cell rows. Used by the run-review view. */
export const getNotebookRunDetail = (runIdOrName) =>
  apiClient.get(`/api/v1/notebooks/runs/${encodeURIComponent(runIdOrName)}`);

/**
 * Shut down the persistent kernel for a notebook, clearing all variables.
 * The next cell execution will start a fresh kernel automatically.
 *
 * DELETE /api/v1/notebooks/{notebookId}/kernel
 */
export const kernelShutdown = (notebookId) =>
  apiClient.delete(`/api/v1/notebooks/${encodeURIComponent(notebookId)}/kernel`);

// Keka API
export const getKekaEmployees = (emails) => {
  const params = new URLSearchParams();
  if (emails) params.set('emails', emails);
  const qs = params.toString();
  return apiClient.get(qs ? `${API_ENDPOINTS.KEKA.EMPLOYEES}?${qs}` : API_ENDPOINTS.KEKA.EMPLOYEES);
};
