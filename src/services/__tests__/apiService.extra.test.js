import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

// Mock ONLY the network boundary (apiClient). Use the real @/constants and
// real @/lib/backendUrl so URL construction is exercised end-to-end.
const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(() => 'get-result'),
    post: vi.fn(() => 'post-result'),
    put: vi.fn(() => 'put-result'),
    delete: vi.fn(() => 'delete-result'),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

import * as api from '../apiService';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';

// ── SSE streaming response helper ─────────────────────────────────────────────
function sseResponse(chunks, { ok = true, statusText = 'OK', status = 200 } = {}) {
  const enc = new TextEncoder();
  const q = chunks.map((c) => enc.encode(c));
  let i = 0;
  return {
    ok,
    status,
    statusText,
    body: {
      getReader: () => ({
        read: () =>
          i < q.length
            ? Promise.resolve({ done: false, value: q[i++] })
            : Promise.resolve({ done: true, value: undefined }),
        cancel: vi.fn(),
      }),
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('apiService (extra coverage)', () => {
  beforeEach(() => {
    Object.values(apiClientMock).forEach((fn) => fn.mockClear());
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete globalThis.fetch;
  });

  describe('agent endpoints not covered by base suite', () => {
    it('getAgentContexts builds url with and without conversationId', () => {
      api.getAgentContexts('a1');
      expect(apiClientMock.get).toHaveBeenCalledWith(
        API_ENDPOINTS.AGENTS.GET_CONTEXTS('a1'),
        { signal: undefined }
      );

      const signal = new AbortController().signal;
      api.getAgentContexts('a1', 'conv 1', signal);
      expect(apiClientMock.get).toHaveBeenCalledWith(
        `${API_ENDPOINTS.AGENTS.GET_CONTEXTS('a1')}?conversation_id=conv%201`,
        { signal }
      );
    });

    it('deleteAgent / publishAgent / unpublishAgent', () => {
      expect(api.deleteAgent('a1')).toBe('delete-result');
      expect(api.publishAgent('a1')).toBe('post-result');
      expect(api.unpublishAgent('a1')).toBe('delete-result');

      expect(apiClientMock.delete).toHaveBeenCalledWith(API_ENDPOINTS.AGENTS.DELETE('a1'));
      expect(apiClientMock.post).toHaveBeenCalledWith(API_ENDPOINTS.AGENTS.PUBLISH('a1'));
      expect(apiClientMock.delete).toHaveBeenCalledWith(API_ENDPOINTS.AGENTS.PUBLISH('a1'));
    });

    it('getAgentConversations uses defaults and custom params', () => {
      api.getAgentConversations('a1');
      expect(apiClientMock.get).toHaveBeenCalledWith(
        `${API_ENDPOINTS.CONVERSATIONS.BY_AGENT('a1')}?page=1&page_size=10&sort_by=updated_at&sort_dir=desc`
      );

      api.getAgentConversations('a1', { page: 3, pageSize: 50, sortBy: '', sortDir: '' });
      expect(apiClientMock.get).toHaveBeenCalledWith(
        `${API_ENDPOINTS.CONVERSATIONS.BY_AGENT('a1')}?page=3&page_size=50`
      );
    });
  });

  describe('conversation history branches', () => {
    it('getConversationHistory with all params', () => {
      api.getConversationHistory('a1', { page: 2, pageSize: 25, sortBy: 'name', sortDir: 'asc' });
      expect(apiClientMock.get).toHaveBeenCalledWith(
        `${API_ENDPOINTS.CONVERSATIONS.LIST}?agent_id=a1&page=2&page_size=25&sort_by=name&sort_dir=asc`
      );
    });
  });

  describe('flow execution / discovery / database extras', () => {
    it('getFlowExecutions includes limit and offset when numbers', () => {
      api.getFlowExecutions('f1', { limit: 5, offset: 10 });
      expect(apiClientMock.get).toHaveBeenCalledWith(API_ENDPOINTS.FLOWS.GET_EXECUTIONS('f1'), {
        params: { debug: false, limit: 5, offset: 10 },
      });
    });

    it('stopExecution and getVectorDatabaseCollections', () => {
      api.stopExecution('e1');
      api.getVectorDatabaseCollections('db1');
      expect(apiClientMock.post).toHaveBeenCalledWith(API_ENDPOINTS.EXECUTIONS.STOP('e1'));
      expect(apiClientMock.get).toHaveBeenCalledWith(API_ENDPOINTS.DATABASES.COLLECTIONS('db1'));
    });
  });

  describe('ML model registry', () => {
    it('listModels with and without stage', () => {
      api.listModels();
      expect(apiClientMock.get).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.GET_ALL);

      api.listModels('staging area');
      expect(apiClientMock.get).toHaveBeenCalledWith(
        `${API_ENDPOINTS.ML_MODELS.GET_ALL}?stage=staging%20area`
      );
    });

    it('getModelVersions / promoteModel / registerModel / deleteModel', () => {
      api.getModelVersions('m1');
      api.promoteModel('m1', 'staging', 'production');
      api.registerModel({ name: 'm1' });
      api.deleteModel('m1');

      expect(apiClientMock.get).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.GET_VERSIONS('m1'));
      expect(apiClientMock.post).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.PROMOTE('m1'), {
        from_stage: 'staging',
        to_stage: 'production',
      });
      expect(apiClientMock.post).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.REGISTER, {
        name: 'm1',
      });
      expect(apiClientMock.delete).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.DELETE('m1'));
    });

    it('predictModel with and without taskParams', () => {
      api.predictModel('m1', 'hello');
      expect(apiClientMock.post).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.PREDICT('m1'), {
        input: 'hello',
        input_type: 'text',
        stage: 'production',
      });

      api.predictModel('m1', 'hi', 'image', 'staging', { temperature: 0.5 });
      expect(apiClientMock.post).toHaveBeenCalledWith(API_ENDPOINTS.ML_MODELS.PREDICT('m1'), {
        input: 'hi',
        input_type: 'image',
        stage: 'staging',
        task_params: { temperature: 0.5 },
      });
    });

    it('listWorkspaceModels with and without includeDebug', () => {
      api.listWorkspaceModels('nb');
      expect(apiClientMock.get).toHaveBeenCalledWith(
        '/api/v1/models/workspace-models?notebook_name=nb'
      );

      api.listWorkspaceModels('nb', { includeDebug: true });
      expect(apiClientMock.get).toHaveBeenCalledWith(
        '/api/v1/models/workspace-models?notebook_name=nb&include_debug=1'
      );
    });
  });

  describe('notebook apiClient endpoints', () => {
    it('listNotebooks / listNotebookRuns / getNotebookAIModels', () => {
      api.listNotebooks();
      api.listNotebookRuns();
      api.getNotebookAIModels();
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/list');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/search/discovery/models');
    });

    it('uploadNotebook appends file to FormData and posts multipart', () => {
      const file = new File(['x'], 'nb.ipynb', { type: 'application/json' });
      api.uploadNotebook(file);
      expect(apiClientMock.post).toHaveBeenCalledTimes(1);
      const [url, form, opts] = apiClientMock.post.mock.calls[0];
      expect(url).toBe('/api/v1/notebooks/upload');
      expect(form).toBeInstanceOf(FormData);
      expect(form.get('file')).toBe(file);
      expect(opts).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });
    });

    it('getNotebookRunView / deleteNotebook / getNotebookContent / updateNotebookContent', () => {
      api.getNotebookRunView('run a');
      api.deleteNotebook('nb a');
      api.getNotebookContent('nb b');
      api.updateNotebookContent('nb c', 'CONTENT');

      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs/run%20a/view', {
        responseType: 'text',
      });
      expect(apiClientMock.delete).toHaveBeenCalledWith('/api/v1/notebooks/nb%20a');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/nb%20b/content');
      expect(apiClientMock.put).toHaveBeenCalledWith('/api/v1/notebooks/nb%20c/content', {
        content: 'CONTENT',
      });
    });

    it('buildNotebookStreamUrl builds a query string with and without token', () => {
      const base = getBackendBaseUrl();
      const url = api.buildNotebookStreamUrl({
        name: 'nb',
        run_name: 'r1',
        parameters: { a: 1 },
        timeout_seconds: 60,
        token: 'tok',
      });
      expect(url.startsWith(`${base}/api/v1/notebooks/execute/stream?`)).toBe(true);
      const parsed = new URL(url);
      expect(parsed.searchParams.get('name')).toBe('nb');
      expect(parsed.searchParams.get('run_name')).toBe('r1');
      expect(parsed.searchParams.get('parameters')).toBe(JSON.stringify({ a: 1 }));
      expect(parsed.searchParams.get('timeout_seconds')).toBe('60');
      expect(parsed.searchParams.get('token')).toBe('tok');

      const urlNoTok = api.buildNotebookStreamUrl({ name: 'nb', run_name: 'r2' });
      expect(new URL(urlNoTok).searchParams.has('token')).toBe(false);
    });
  });

  describe('notebook run lifecycle (DB-backed)', () => {
    it('createNotebookRun with defaults and overrides', () => {
      api.createNotebookRun({ notebookId: 'n1', notebookName: 'N', runName: 'run1' });
      expect(apiClientMock.post).toHaveBeenCalledWith('/api/v1/notebooks/runs', {
        notebook_id: 'n1',
        notebook_name: 'N',
        run_name: 'run1',
        kind: 'run-all',
        parent_run_id: null,
        cell_id: null,
      });

      api.createNotebookRun({
        notebookId: 'n1',
        notebookName: 'N',
        runName: 'run2',
        kind: 'single-cell',
        parentRunId: 'p1',
        cellId: 'c1',
      });
      expect(apiClientMock.post).toHaveBeenCalledWith('/api/v1/notebooks/runs', {
        notebook_id: 'n1',
        notebook_name: 'N',
        run_name: 'run2',
        kind: 'single-cell',
        parent_run_id: 'p1',
        cell_id: 'c1',
      });
    });

    it('finalizeNotebookRun', () => {
      api.finalizeNotebookRun('run id', { status: 'success', durationSeconds: 3, stdout: 'out' });
      expect(apiClientMock.post).toHaveBeenCalledWith('/api/v1/notebooks/runs/run%20id/finalize', {
        status: 'success',
        duration_seconds: 3,
        stdout: 'out',
      });
    });

    it('listNotebookRunsFiltered with defaults and all params', () => {
      api.listNotebookRunsFiltered();
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs?limit=100');

      api.listNotebookRunsFiltered({ notebookId: 'n1', includeChildren: true, limit: 5 });
      expect(apiClientMock.get).toHaveBeenCalledWith(
        '/api/v1/notebooks/runs?notebook_id=n1&include_children=true&limit=5'
      );

      api.listNotebookRunsFiltered({ limit: 0 });
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs');
    });

    it('getNotebookRunDetail / kernelShutdown', () => {
      api.getNotebookRunDetail('run x');
      api.kernelShutdown('nb x');
      expect(apiClientMock.get).toHaveBeenCalledWith('/api/v1/notebooks/runs/run%20x');
      expect(apiClientMock.delete).toHaveBeenCalledWith('/api/v1/notebooks/nb%20x/kernel');
    });
  });

  describe('keka employees', () => {
    it('getKekaEmployees with and without emails', () => {
      api.getKekaEmployees();
      expect(apiClientMock.get).toHaveBeenCalledWith(API_ENDPOINTS.KEKA.EMPLOYEES);

      api.getKekaEmployees('a@b.com,c@d.com');
      expect(apiClientMock.get).toHaveBeenCalledWith(
        `${API_ENDPOINTS.KEKA.EMPLOYEES}?emails=a%40b.com%2Cc%40d.com`
      );
    });
  });

  describe('notebookAIGenerate (SSE)', () => {
    it('streams chunks then completes on done event', async () => {
      const fetchMock = vi.fn(() =>
        Promise.resolve(
          sseResponse([
            'data: {"type":"code","chunk":"print(1)"}\n',
            'not-a-data-line\n',
            'data: {bad json}\n',
            'data: {"done":true}\n',
          ])
        )
      );
      globalThis.fetch = fetchMock;

      const onChunk = vi.fn();
      const onDone = vi.fn();
      await api.notebookAIGenerate(
        { prompt: 'p', context: 'c', type: 't', model: 'm', token: 'tok' },
        onChunk,
        onDone
      );

      const [url, opts] = fetchMock.mock.calls[0];
      expect(url).toBe(`${getBackendBaseUrl()}/api/v1/notebooks/ai/generate`);
      expect(opts.method).toBe('POST');
      expect(opts.headers.Authorization).toBe('Bearer tok');
      expect(JSON.parse(opts.body)).toEqual({ prompt: 'p', context: 'c', type: 't', model: 'm' });

      expect(onChunk).toHaveBeenCalledWith({ type: 'code', chunk: 'print(1)' });
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('calls onDone when stream ends without a done event', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(sseResponse(['data: {"type":"text","chunk":"hi"}\n']))
      );
      const onChunk = vi.fn();
      const onDone = vi.fn();
      await api.notebookAIGenerate({ token: 't' }, onChunk, onDone);
      expect(onChunk).toHaveBeenCalledWith({ type: 'text', chunk: 'hi' });
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('throws when response not ok', async () => {
      globalThis.fetch = vi.fn(() => Promise.resolve(sseResponse([], { ok: false, status: 500 })));
      await expect(
        api.notebookAIGenerate({ token: 't' }, vi.fn(), vi.fn())
      ).rejects.toThrow('AI generate failed: 500');
    });
  });

  describe('notebookAIGenerateNotebook (SSE)', () => {
    it('streams blocks then completes with total_blocks', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          sseResponse([
            'data: {"block_index":0,"type":"code","content":"x"}\n',
            'data: {"done":true,"total_blocks":4}\n',
          ])
        )
      );
      const onBlock = vi.fn();
      const onDone = vi.fn();
      await api.notebookAIGenerateNotebook({ prompt: 'p', model: 'm', token: 't' }, onBlock, onDone);
      expect(onBlock).toHaveBeenCalledWith({ block_index: 0, type: 'code', content: 'x' });
      expect(onDone).toHaveBeenCalledWith(4);
    });

    it('calls onDone(0) when stream ends without done', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(sseResponse(['data: {"block_index":1,"type":"md","content":"y"}\n']))
      );
      const onBlock = vi.fn();
      const onDone = vi.fn();
      await api.notebookAIGenerateNotebook({ token: 't' }, onBlock, onDone);
      expect(onBlock).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(0);
    });

    it('throws when not ok', async () => {
      globalThis.fetch = vi.fn(() => Promise.resolve(sseResponse([], { ok: false, status: 502 })));
      await expect(
        api.notebookAIGenerateNotebook({ token: 't' }, vi.fn(), vi.fn())
      ).rejects.toThrow('AI generate-notebook failed: 502');
    });
  });

  describe('notebookAICellDiff', () => {
    it('returns parsed json on success', async () => {
      const json = { operations: [{ action: 'replace' }], explanation: 'why' };
      globalThis.fetch = vi.fn(() =>
        Promise.resolve({ ok: true, json: () => Promise.resolve(json) })
      );
      const result = await api.notebookAICellDiff({
        prompt: 'p',
        cellSource: 'src',
        cellType: 'code',
        cellIndex: 2,
        contextCells: ['a'],
        model: 'm',
        token: 't',
      });
      expect(result).toBe(json);

      const [url, opts] = globalThis.fetch.mock.calls[0];
      expect(url).toBe(`${getBackendBaseUrl()}/api/v1/notebooks/ai/cell-diff`);
      expect(JSON.parse(opts.body)).toEqual({
        prompt: 'p',
        cell_source: 'src',
        cell_type: 'code',
        cell_index: 2,
        context_cells: ['a'],
        model: 'm',
      });
    });

    it('defaults cell_index to 0 when undefined', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
      );
      await api.notebookAICellDiff({ token: 't' });
      expect(JSON.parse(globalThis.fetch.mock.calls[0][1].body).cell_index).toBe(0);
    });

    it('throws with status and body when not ok', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve({ ok: false, status: 400, text: () => Promise.resolve('boom') })
      );
      await expect(api.notebookAICellDiff({ token: 't' })).rejects.toThrow(
        'AI cell-diff failed (400): boom'
      );
    });
  });

  describe('kernelExecuteCell (SSE)', () => {
    it('handles log, run_started and done events', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          sseResponse([
            'event: log\ndata: line-1\n',
            'event: run_started\ndata: {"run_id":"r99"}\n',
            'event: done\ndata: {"status":"success"}\n',
          ])
        )
      );
      const onLog = vi.fn();
      const onDone = vi.fn();
      const onRunStarted = vi.fn();
      const cancel = api.kernelExecuteCell(
        {
          notebookId: 'nb 1',
          source: 'print(1)',
          token: 'tok',
          cellId: 'c1',
          parentRunId: 'p1',
          notebookUuid: 'u1',
        },
        onLog,
        onDone,
        onRunStarted
      );
      await flush();

      const [url, opts] = globalThis.fetch.mock.calls[0];
      expect(url).toBe(
        `${getBackendBaseUrl()}/api/v1/notebooks/nb%201/kernel/execute/stream`
      );
      expect(JSON.parse(opts.body)).toEqual({
        source: 'print(1)',
        timeout_seconds: 300,
        cell_id: 'c1',
        parent_run_id: 'p1',
        notebook_uuid: 'u1',
      });
      expect(onLog).toHaveBeenCalledWith('line-1');
      expect(onRunStarted).toHaveBeenCalledWith('r99');
      expect(onDone).toHaveBeenCalledWith({ status: 'success' });
      // cancel after finish should be a no-op (finished already true)
      onDone.mockClear();
      cancel();
      expect(onDone).not.toHaveBeenCalled();
    });

    it('finishes with error status when response not ok', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(sseResponse([], { ok: false, status: 500 }))
      );
      const onDone = vi.fn();
      api.kernelExecuteCell({ notebookId: 'nb', token: 't' }, vi.fn(), onDone);
      await flush();
      expect(onDone).toHaveBeenCalledWith({ status: 'error' });
    });

    it('emits error log and finishes error on error event', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(sseResponse(['event: error\ndata: kaboom\n']))
      );
      const onLog = vi.fn();
      const onDone = vi.fn();
      api.kernelExecuteCell({ notebookId: 'nb', token: 't' }, onLog, onDone);
      await flush();
      expect(onLog).toHaveBeenCalledWith('ERROR: kaboom');
      expect(onDone).toHaveBeenCalledWith({ status: 'error' });
    });

    it('falls back to success status when done payload is malformed', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(sseResponse(['event: done\ndata: {not-json}\n']))
      );
      const onDone = vi.fn();
      api.kernelExecuteCell({ notebookId: 'nb', token: 't' }, vi.fn(), onDone);
      await flush();
      expect(onDone).toHaveBeenCalledWith({ status: 'success' });
    });

    it('ignores malformed run_started payload but still finishes on stream end', async () => {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(sseResponse(['event: run_started\ndata: {bad}\n']))
      );
      const onDone = vi.fn();
      const onRunStarted = vi.fn();
      api.kernelExecuteCell({ notebookId: 'nb', token: 't' }, vi.fn(), onDone, onRunStarted);
      await flush();
      expect(onRunStarted).not.toHaveBeenCalled();
      expect(onDone).toHaveBeenCalledWith({ status: 'success' });
    });

    it('finishes with error status when fetch rejects', async () => {
      globalThis.fetch = vi.fn(() => Promise.reject(new Error('network down')));
      const onDone = vi.fn();
      api.kernelExecuteCell({ notebookId: 'nb', token: 't' }, vi.fn(), onDone);
      await flush();
      expect(onDone).toHaveBeenCalledWith({ status: 'error' });
    });

    it('cancel() before completion reports cancelled and cancels reader', async () => {
      const cancelSpy = vi.fn();
      let resolveRead;
      globalThis.fetch = vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          statusText: 'OK',
          body: {
            getReader: () => ({
              read: () => new Promise((res) => (resolveRead = res)),
              cancel: cancelSpy,
            }),
          },
        })
      );
      const onDone = vi.fn();
      const cancel = api.kernelExecuteCell({ notebookId: 'nb', token: 't' }, vi.fn(), onDone);
      await flush(); // let the async fetch resolve and block on read()
      cancel();
      expect(onDone).toHaveBeenCalledWith({ status: 'cancelled' });
      expect(cancelSpy).toHaveBeenCalled();
      // unblock the pending read so the loop can settle without further onDone calls
      onDone.mockClear();
      resolveRead?.({ done: true, value: undefined });
      await flush();
      expect(onDone).not.toHaveBeenCalled();
    });
  });
});
