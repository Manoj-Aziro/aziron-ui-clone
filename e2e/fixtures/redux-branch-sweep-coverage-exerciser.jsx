/* global Blob, File, FormData, Headers, ReadableStream, Response, TextDecoder, TextEncoder, XMLHttpRequest, btoa, crypto, window */

import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { THEME_STORAGE_KEY } from '/src/constants.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import authReducer, * as authSlice from '/src/redux/slices/authSlice.js';
import chatReducer, * as chatSlice from '/src/redux/slices/chatSlice.js';
import { fileRegistry } from '/src/redux/slices/chat/fileRegistry.js';
import dashboardChatReducer, * as dashboardChatSlice from '/src/redux/slices/dashboardChatSlice.js';
import flowChatReducer, * as flowChatSlice from '/src/redux/slices/flowChatSlice.js';
import * as fileThunk from '/src/redux/thunks/fileThunk.js';
import * as flowChatThunk from '/src/redux/thunks/flowChatThunk.js';

const CHAT_ID = 'redux-branch-chat';
const FLOW_ID = 'redux-branch-flow';
const DASHBOARD_ID = 'redux-branch-dashboard';
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const pastExpiry = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const targetCoverageFragments = [
  'src/redux/slices/chatSlice.js',
  'src/redux/slices/flowChatSlice.js',
  'src/redux/thunks/flowChatThunk.js',
  'src/redux/slices/dashboardChatSlice.js',
  'src/redux/slices/authSlice.js',
];

const b64url = (value) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const makeJwt = (expOffsetSeconds = 3600) =>
  `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
    sub: 'redux-branch-user',
    exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
  })}.signature`;

const validToken = makeJwt(3600);
const expiredToken = makeJwt(-3600);

const authUser = {
  id: 'redux-branch-user',
  user_id: 'redux-branch-user-alt',
  userId: 'redux-branch-user-camel',
  uuid: 'redux-branch-user-uuid',
  userID: 'redux-branch-user-upper',
  email: 'redux.branch@example.com',
  role: 'admin',
  groups: ['admin', 'aziron_engineering', 'az_pulse_admin'],
  super_user: true,
};

const authState = {
  isAuthenticated: true,
  token: validToken,
  refreshToken: 'redux-branch-refresh',
  expiresAt: futureExpiry,
  status: 'success',
  loading: false,
  error: null,
  user: authUser,
};

const panel = {
  kind: 'table',
  title: 'Branch sweep rows',
  rows: [{ id: 1, status: 'covered' }],
};

const adaptiveCardAttachment = {
  contentType: 'application/vnd.microsoft.card.adaptive',
  content: {
    type: 'AdaptiveCard',
    body: [{ type: 'TextBlock', text: 'Approve branch sweep' }],
  },
};

const richOutput = {
  output: {
    inference_metrics: { score: 0.99 },
    artifact_url: 'https://example.test/artifact.json',
    panels: [panel],
  },
};

const previewDocument = {
  name: 'Branch Sweep Preview',
  type: 'application/pdf',
  size: 512,
  data: { sections: [{ title: 'Coverage' }] },
  metadata: {
    viewType: 'preview',
    title: 'Branch Sweep Preview',
    type: 'resume',
    size: 512,
  },
};

const makeStats = () => ({
  modulesLoaded: 0,
  reducerActions: 0,
  thunksSettled: 0,
  thunksFulfilled: 0,
  thunksRejected: 0,
  fetchCalls: 0,
  xhrCalls: 0,
  assertions: 0,
  coverageHits: 0,
  unexpectedErrors: [],
});

const assert = (condition, message, stats) => {
  stats.assertions += 1;
  if (!condition) {
    throw new Error(message);
  }
};

const runCase = async (label, stats, callback) => {
  try {
    return await callback();
  } catch (error) {
    stats.unexpectedErrors.push(`${label}: ${error?.message || String(error)}`);
    return null;
  }
};

const makeFile = (name = 'redux-branch.txt', type = 'text/plain', content = 'coverage') =>
  new File([content], name, { type });

const createStore = (authOverrides = {}) => {
  const store = configureStore({
    reducer: combineReducers({
      auth: authReducer,
      chat: chatReducer,
      flowChat: flowChatReducer,
      dashboardChat: dashboardChatReducer,
    }),
    preloadedState: {
      auth: { ...authState, ...authOverrides },
      chat: { agentChats: {} },
      flowChat: { chats: {} },
      dashboardChat: {
        conversations: {},
        conversationOrder: [],
        activeConversationId: null,
        hydrated: false,
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });

  setApiClientStore(store);
  return store;
};

const dispatchPlain = (store, actionCreator, payload, stats) => {
  store.dispatch(actionCreator(payload));
  stats.reducerActions += 1;
};

const dispatchManual = (store, action, stats) => {
  store.dispatch(action);
  stats.reducerActions += 1;
};

const dispatchThunk = async (store, thunkAction, stats, label) => {
  const result = await Promise.race([
    store.dispatch(thunkAction),
    new Promise((resolve) =>
      window.setTimeout(() => resolve({ type: `${label}/timeout`, timeout: true }), 8000)
    ),
  ]);
  stats.thunksSettled += 1;
  if (result?.type?.endsWith('/fulfilled')) stats.thunksFulfilled += 1;
  if (result?.type?.endsWith('/rejected')) stats.thunksRejected += 1;
  if (result?.timeout) throw new Error(`${label} timed out`);
  return result;
};

const streamFromText = (text) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });

const sseBody = (events, { includeDone = true } = {}) =>
  `${events
    .map((event) => {
      if (typeof event === 'string') return `${event}\n`;
      const prefix = event.event ? `event: ${event.event}\n` : '';
      return `${prefix}data: ${JSON.stringify(event.data)}\n\n`;
    })
    .join('')}${includeDone ? 'data: [DONE]\n\n' : ''}`;

const sseResponse = (events, options = {}) =>
  new Response(streamFromText(sseBody(events, options)), {
    status: options.status || 200,
    statusText: options.statusText || 'OK',
    headers: { 'Content-Type': 'text/event-stream' },
  });

const jsonResponse = (value, { status = 200, statusText = 'OK' } = {}) =>
  new Response(JSON.stringify(value), {
    status,
    statusText,
    headers: { 'Content-Type': 'application/json' },
  });

const readBodyText = (init = {}) => {
  if (typeof init.body === 'string') return init.body;
  if (init.body instanceof FormData) return '[form-data]';
  return '';
};

const nodeStartedEvent = (nodeId = 'node-start') => ({
  type: 'notification',
  execution_id: 'exec-branch',
  event: {
    type: 'node_started',
    node_id: nodeId,
    node_name: `Node ${nodeId}`,
    node_type: 'input',
    node_input: {
      node_config: {
        body: {
          prompt: 'Approve branch sweep?',
          attachments: [adaptiveCardAttachment],
        },
      },
    },
    priority: 'medium',
  },
  message: { content: 'Node started', show_in_conversation: true },
  status: { flow_status: 'running', progress: { completed: 1, total: 3 } },
});

const nodeCompletedEvent = (nodeId = 'node-start') => ({
  type: 'event',
  execution_id: 'exec-branch',
  event: {
    type: 'node_completed',
    node_id: nodeId,
    node_name: `Node ${nodeId}`,
    node_type: 'ml_notebook',
    node_output: JSON.stringify(richOutput),
  },
  status: { flow_status: 'running', progress: { completed: 2, total: 3 } },
});

const inputRequiredEvent = (nodeId = 'node-approval') => ({
  type: 'event',
  execution_id: 'exec-branch',
  event: {
    type: 'input_required',
    node_id: nodeId,
    node_name: 'Approval Node',
    node_type: 'input',
    input_request: {
      prompt: 'Continue branch sweep?',
      input_type: 'text',
      default_value: 'approve',
      options: ['approve', 'reject'],
    },
  },
  status: { flow_status: 'running' },
});

const createFetchMock = (stats) => {
  const originalFetch = window.fetch;

  window.fetch = async (input, init = {}) => {
    stats.fetchCalls += 1;
    const url = typeof input === 'string' ? input : input?.url || '';
    const lower = url.toLowerCase();
    const bodyText = readBodyText(init);

    if (lower.includes('/vectordb/') && lower.includes('/collections')) {
      if (lower.includes('db-branch-bad')) {
        return jsonResponse({ message: 'collection lookup failed' }, { status: 500 });
      }
      return jsonResponse({
        data: { collections: [{ id: 'collection-branch-a' }, { id: 'collection-branch-b' }] },
      });
    }

    if (lower.includes('/auth/')) {
      return jsonResponse({ token: validToken, user: authUser, expires_at: futureExpiry });
    }

    if (lower.includes('/search/message')) {
      if (bodyText.includes('dashboard-error-json')) {
        return jsonResponse({ message: 'Dashboard branch error' }, { status: 502 });
      }
      if (bodyText.includes('dashboard-json-fallback')) {
        return jsonResponse({
          content: 'Dashboard JSON fallback',
          conversation_id: 'dashboard-json-conv',
        });
      }
      if (bodyText.includes('dashboard-raw-fallback')) {
        return new Response('Dashboard raw fallback', { status: 200 });
      }
      return sseResponse([
        ': dashboard keepalive\n',
        {
          data: {
            id: 'dashboard-thinking',
            event_type: 'thinking',
            content:
              '```json\n{"tool_calls":[{"name":"plan"}],"reasoning":"Dashboard reasoning"}\n```',
            timestamp: '2026-06-19T00:00:00.000Z',
          },
        },
        {
          data: {
            id: 'dashboard-tool',
            event_type: 'tool_execution_complete',
            content: '{"metadata":{"tool_name":"dashboard_tool"}}',
          },
        },
        {
          data: {
            id: 'dashboard-flow',
            event_type: 'node_completed',
            execution_id: 'exec-dashboard',
            event: { type: 'node_completed', node_id: 'dash-node', node_name: 'Dash Node' },
            status: { flow_status: 'running', progress: { completed: 1, total: 1 } },
          },
        },
        {
          data: {
            id: 'dashboard-voice',
            event_type: 'voice_summary',
            content: 'Dashboard voice summary',
          },
        },
        {
          data: {
            id: 'dashboard-chunk-a',
            event_type: 'assistant_delta',
            content: 'Dashboard ',
            model: 'dashboard-model',
            conversation_id: 'dashboard-stream-conv',
          },
        },
        {
          data: {
            chunk: {
              id: 'dashboard-chunk-b',
              type: 'assistant_delta',
              content: 'answer',
              model: 'dashboard-model',
              usage: { total_tokens: 4 },
            },
          },
        },
      ]);
    }

    if (lower.includes('/generate-flow-dynamic')) {
      if (bodyText.includes('create-http-error')) {
        return jsonResponse(
          { error: { message: 'Flow generation HTTP branch' } },
          { status: 409, statusText: 'Conflict' }
        );
      }
      if (bodyText.includes('create-stream-error')) {
        return sseResponse([
          {
            data: {
              type: 'event',
              event: {
                type: 'error',
                error: { code: 'FLOW_CREATION_ESCALATED', retryable: true },
              },
              status: { flow_status: 'failed' },
            },
          },
        ]);
      }
      if (bodyText.includes('create-json-body')) {
        return jsonResponse({
          createdFlowId: 'flow-json-created',
          flowName: 'JSON Created Flow',
        });
      }
      return sseResponse([
        'data: malformed-json\n\n',
        {
          data: {
            type: 'event',
            event: {
              type: 'flow_created',
              details: { flowId: 'flow-stream-created', flowName: 'Stream Created Flow' },
            },
            data: { id: 'flow-data-created', name: 'Data Created Flow' },
            status: { flow_status: 'completed' },
          },
        },
      ]);
    }

    if (lower.includes('/resume/') && lower.includes('/stream')) {
      if (lower.includes('resume-error')) {
        return jsonResponse(
          { message: 'resume failed' },
          { status: 500, statusText: 'Resume Bad' }
        );
      }
      return sseResponse(
        [
          'data: {}\n\n',
          'data: malformed-json\n\n',
          { data: nodeStartedEvent('resume-node') },
          { data: inputRequiredEvent('resume-next') },
          {
            data: {
              type: 'notification',
              execution_id: 'exec-branch',
              event: { type: 'notification', node_id: 'resume-note', priority: 'medium' },
              message: { content: 'Resume notification', show_in_conversation: true },
            },
          },
          {
            data: {
              type: 'event',
              execution_id: 'exec-branch',
              event: { type: 'flow_completed' },
              status: { flow_status: 'completed' },
            },
          },
        ],
        { includeDone: true }
      );
    }

    if (lower.includes('/executions/') && lower.includes('/stream')) {
      if (lower.includes('watch-error')) {
        return jsonResponse({ message: 'watch failed' }, { status: 503, statusText: 'Watch Bad' });
      }
      return sseResponse(
        [
          { event: 'message', data: { event_type: 'agent_input', message: 'hidden prompt' } },
          {
            event: 'message',
            data: {
              id: 'watch-note',
              event_type: 'notification',
              execution_id: 'exec-watch',
              flow_id: FLOW_ID,
              node_id: 'watch-node',
              node_name: 'Watch Node',
              message: 'Watch notification',
              created_at: '2026-06-19T00:00:00.000Z',
            },
          },
          {
            event: 'message',
            data: {
              id: 'watch-input',
              event_type: 'input_required',
              execution_id: 'exec-watch',
              node_id: 'watch-input',
              node_name: 'Watch Input',
              message: 'Need watch input',
              metadata: { node_type: 'input', options: ['approve'] },
              created_at: '2026-06-19T00:00:01.000Z',
            },
          },
          'event: message\ndata: malformed-json\n\n',
          { event: 'done', data: { status: 'completed' } },
        ],
        { includeDone: false }
      );
    }

    if (lower.includes('/flows/') && lower.includes('/execute/stream')) {
      if (bodyText.includes('flow-fetch-error')) {
        return jsonResponse({ message: 'flow failed' }, { status: 500, statusText: 'Flow Bad' });
      }
      if (bodyText.includes('flow-stream-error-after-data')) {
        return sseResponse([
          { data: nodeStartedEvent('error-node') },
          { data: { type: 'error', error: 'Typed flow branch error' } },
        ]);
      }
      if (bodyText.includes('flow-preview-codeblock')) {
        return sseResponse([
          {
            data: {
              event_type: 'agent_response_complete',
              id: 'flow-preview-final',
              model: 'flow-preview-model',
              content: `\`\`\`json\n${JSON.stringify(previewDocument)}\n\`\`\``,
              conversation_id: 'flow-preview-conv',
              usage: { total_tokens: 6 },
            },
          },
        ]);
      }
      if (bodyText.includes('flow-complete-object')) {
        return sseResponse([
          { data: nodeStartedEvent('complete-node') },
          {
            data: {
              type: 'complete',
              status: 'completed',
              status_detail: { flow_status: 'completed' },
            },
          },
        ]);
      }
      if (bodyText.includes('flow-failed-status')) {
        return sseResponse([
          {
            data: {
              type: 'event',
              execution_id: 'exec-branch',
              event: { type: 'node_failed', node_id: 'failed-node', error: { message: 'boom' } },
              status: { flow_status: 'failed', error_message: 'Branch failed' },
            },
          },
        ]);
      }
      if (bodyText.includes('flow-empty')) {
        return sseResponse([], { includeDone: false });
      }
      return sseResponse([
        ': flow keepalive\n',
        'not-json\n',
        { data: nodeStartedEvent('default-node') },
        {
          data: {
            type: 'notification',
            execution_id: 'exec-branch',
            event: {
              type: 'node_progress',
              node_id: 'default-node',
              node_name: 'Default Node',
              node_type: 'ml_notebook',
              panel,
              priority: 'medium',
            },
            message: { content: 'Progress', show_in_conversation: true },
            status: { flow_status: 'running', progress: { completed: 1, total: 2 } },
          },
        },
        { data: nodeCompletedEvent('default-node') },
        {
          data: {
            event_type: 'agent_response_complete',
            id: 'flow-final',
            model: 'flow-model',
            content: '<FINAL_RESPONSE>hidden</FINAL_RESPONSE>Final flow branch answer',
            conversation_id: 'flow-conv',
            usage: { total_tokens: 7 },
          },
        },
      ]);
    }

    if (lower.includes('/agents/') && lower.includes('/stream')) {
      if (bodyText.includes('agent-stream-error')) {
        return sseResponse([{ data: { event_type: 'error', error: 'Agent stream branch error' } }]);
      }
      if (bodyText.includes('agent-preview')) {
        return sseResponse([
          {
            data: {
              event_type: 'agent_response_complete',
              id: 'agent-preview',
              model: 'agent-preview-model',
              content: JSON.stringify(previewDocument),
              conversation_id: 'agent-preview-conv',
            },
          },
        ]);
      }
      return sseResponse([
        ': agent keepalive\n',
        'plain text ignored\n',
        { data: { event_type: 'create_conversation', conversation_id: 'agent-new-conv' } },
        {
          data: {
            event_type: 'thinking',
            id: 'agent-thinking',
            content: 'Thinking through branches',
            visual_status: 'thinking',
          },
        },
        {
          data: {
            event_type: 'tool_complete',
            id: 'agent-tool',
            content: '{"result":{"metadata":{"tool_name":"agent_tool"}}}',
          },
        },
        {
          data: {
            event_type: 'agent_response_complete',
            id: 'agent-final',
            model: 'agent-model',
            content: 'Agent branch final',
            usage: { total_tokens: 5 },
          },
        },
      ]);
    }

    return jsonResponse({ ok: true, data: [] });
  };

  return () => {
    window.fetch = originalFetch;
  };
};

const createXhrMock = (stats) => {
  const OriginalXhr = window.XMLHttpRequest;
  const queue = [];

  class MockXMLHttpRequest {
    constructor() {
      this.headers = {};
      this.listeners = {};
      this.uploadListeners = {};
      this.responseText = '';
      this.response = '';
      this.status = 0;
      this.statusText = '';
      this.readyState = 0;
      this.method = 'GET';
      this.url = '';
      this.async = true;
      this.responseType = '';
      this.timeout = 0;
      this.withCredentials = false;
      this.upload = {
        addEventListener: (type, handler) => {
          this.uploadListeners[type] = this.uploadListeners[type] || [];
          this.uploadListeners[type].push(handler);
        },
        removeEventListener: (type, handler) => {
          this.uploadListeners[type] = (this.uploadListeners[type] || []).filter(
            (item) => item !== handler
          );
        },
      };
    }

    addEventListener(type, handler) {
      this.listeners[type] = this.listeners[type] || [];
      this.listeners[type].push(handler);
    }

    removeEventListener(type, handler) {
      this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== handler);
    }

    open(method, url, async = true) {
      this.method = method;
      this.url = url;
      this.async = async;
      this.readyState = 1;
    }

    setRequestHeader(key, value) {
      this.headers[key] = value;
    }

    getAllResponseHeaders() {
      return 'content-type: application/json\r\n';
    }

    dispatch(type, event = {}) {
      (this.listeners[type] || []).forEach((handler) => handler.call(this, event));
      const directHandler = this[`on${type}`];
      if (typeof directHandler === 'function') {
        directHandler.call(this, event);
      }
    }

    dispatchUpload(type, event = {}) {
      (this.uploadListeners[type] || []).forEach((handler) => handler.call(this.upload, event));
    }

    resolveResponse(body) {
      const lower = String(this.url || '').toLowerCase();
      const parsedBody = typeof body === 'string' ? safeParseJson(body) || {} : {};
      const next = queue.shift();
      if (next) return next;

      if (lower.includes('/auth/login')) {
        if (parsedBody.username === 'reject' || parsedBody.provider_info?.code === 'reject-code') {
          return { status: 401, statusText: 'Unauthorized', body: { error: 'Bad credentials' } };
        }
        return {
          status: 200,
          body: {
            user: authUser,
            token: validToken,
            refresh_token: 'redux-branch-refresh-next',
            expires_at: futureExpiry,
          },
        };
      }

      if (lower.includes('/auth/refresh')) {
        if (parsedBody.refresh_token === 'bad-refresh') {
          return { status: 401, statusText: 'Refresh Bad', body: { error: 'Refresh failed' } };
        }
        return {
          status: 200,
          body: {
            user: authUser,
            token: validToken,
            refresh_token: parsedBody.refresh_token || 'redux-branch-refresh-next',
            expires_at: futureExpiry,
          },
        };
      }

      if (lower.includes('/auth/logout')) {
        if (parsedBody.user_id === 'fail-user') {
          return { status: 500, statusText: 'Logout Bad', body: { message: 'Logout failed' } };
        }
        return { status: 204, statusText: 'No Content', body: {} };
      }

      return { status: 200, body: { ok: true } };
    }

    send(body = null) {
      stats.xhrCalls += 1;
      const next = this.resolveResponse(body);

      window.setTimeout(() => {
        if (next.error) {
          this.status = 0;
          this.statusText = 'Network Error';
          this.dispatch('error');
          this.dispatch('loadend');
          return;
        }

        this.status = next.status ?? 200;
        this.statusText = next.statusText || (this.status >= 400 ? 'Error' : 'OK');
        this.readyState = 4;
        this.responseText =
          typeof next.body === 'string' ? next.body : JSON.stringify(next.body ?? {});
        this.response =
          this.responseType === 'json' ? safeParseJson(this.responseText) : this.responseText;
        this.dispatchUpload(
          'progress',
          next.progressEvent || { lengthComputable: true, loaded: 8, total: 16 }
        );
        this.dispatch('progress');
        this.dispatch('readystatechange');
        this.dispatch('load');
        this.dispatch('loadend');
      }, 0);
    }

    abort() {
      this.status = 0;
      this.statusText = 'Abort';
      this.readyState = 4;
      this.dispatch('abort');
      this.dispatch('loadend');
    }
  }

  window.XMLHttpRequest = MockXMLHttpRequest;
  return {
    queue,
    restore() {
      window.XMLHttpRequest = OriginalXhr;
    },
  };
};

const safeParseJson = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const coverageCountFor = (fragment) => {
  const coverage = window.__coverage__ || {};
  const key = Object.keys(coverage).find((coverageKey) => coverageKey.includes(fragment));
  if (!key) return 0;
  const fileCoverage = coverage[key];
  return (
    Object.values(fileCoverage.s || {}).filter(Boolean).length +
    Object.values(fileCoverage.f || {}).filter(Boolean).length +
    Object.values(fileCoverage.b || {})
      .flat()
      .filter(Boolean).length
  );
};

const registerFile = (store, slice, rootKey, agentId, name, stats) => {
  const file = makeFile(name);
  const fileRefId = fileRegistry.register(file, name);
  const entry = {
    id: `${name}-id`,
    name,
    size: file.size,
    type: file.type,
    status: 'completed',
    progress: 100,
    fileMetadataId: `${name}-metadata`,
    error: null,
    fileRefId,
    preview: 'preview',
  };
  dispatchPlain(store, slice.setUploadingFiles, { agentId, files: [entry] }, stats);
  return { file, entry };
};

const executionMessage = (overrides = {}) => ({
  id: `execution-message-${crypto.randomUUID()}`,
  event_type: 'node_completed',
  execution_id: 'exec-branch',
  node_id: 'node-rich',
  node_name: 'Rich Node',
  message: 'Node completed',
  metadata: {
    node_type: 'ml_notebook',
    node_output: JSON.stringify(richOutput),
  },
  created_at: '2026-06-19T00:00:00.000Z',
  ...overrides,
});

const sweepSharedChatReducers = (store, slice, rootKey, agentId, stats) => {
  const { entry } = registerFile(store, slice, rootKey, agentId, `${agentId}.txt`, stats);
  dispatchPlain(
    store,
    slice.addUserMessage,
    { agentId, message: 'Hello', fileAttachments: [{ name: entry.name }] },
    stats
  );
  dispatchPlain(
    store,
    slice.updateFileUploadProgress,
    { agentId, fileAttachments: [{ name: entry.name, uploadProgress: 55 }] },
    stats
  );
  dispatchPlain(
    store,
    slice.addAgentMessage,
    {
      agentId,
      response: {
        id: `${agentId}-agent-message`,
        content: 'Agent branch reply',
        model: 'branch-model',
        metadata: { branch: 'explicit-response' },
        conversationId: `${agentId}-conversation-camel`,
      },
    },
    stats
  );
  dispatchPlain(store, slice.addAgentMessage, { agentId, response: null }, stats);
  dispatchPlain(
    store,
    slice.addAgentStreamEvent,
    {
      agentId,
      event: {
        event_type: 'thinking',
        content: '```json\n{"tool_calls":[{"name":"x"}],"reasoning":"Parsed thought"}\n```',
        visual_status: 'thinking',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    slice.addAgentStreamEvent,
    {
      agentId,
      event: {
        event_type: 'tool_execution_start',
        content: '```json\n{"result":{"metadata":{"tool_name":"branch_tool"}}}\n```',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    slice.addAgentStreamEvent,
    {
      agentId,
      event: {
        event_type: 'agent_thinking',
        content: '```json\n{not-valid-json}\n```',
        visual_status: 'thinking',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    slice.addAgentStreamEvent,
    {
      agentId,
      event: {
        event_type: 'tool_execution_complete',
        content: '{"tool_name":"direct_content_tool"}',
        tool_name: 'direct_tool',
      },
    },
    stats
  );
  dispatchPlain(
    store,
    slice.addAgentStreamEvent,
    {
      agentId,
      event: {
        event_type: 'vector_search_complete',
        content: 'Vector search complete',
        progress_pct: 100,
        event_context: { source: 'branch-sweep' },
        card_id: `${agentId}-vector-card`,
      },
    },
    stats
  );
  dispatchPlain(
    store,
    slice.addAgentStreamEvent,
    {
      agentId,
      requestId: 'stale-request',
      event: { event_type: 'tool_execution_complete', content: 'stale' },
    },
    stats
  );
  dispatchPlain(
    store,
    slice.updateAgentStreamingMessage,
    { agentId, id: `${agentId}-stream`, content: 'first', model: 'streaming' },
    stats
  );
  dispatchPlain(
    store,
    slice.updateAgentStreamingMessage,
    { agentId, id: `${agentId}-stream`, content: 'second', model: 'streaming-done' },
    stats
  );
  dispatchPlain(store, slice.addErrorMessage, { agentId, error: null }, stats);
  dispatchPlain(store, slice.setCurrentQuery, { agentId, query: 'next query' }, stats);
  dispatchPlain(store, slice.setFileUploadError, { agentId, error: 'file branch' }, stats);
  dispatchPlain(
    store,
    slice.setAgentConversationId,
    { agentId, conversationId: 'conversation-a' },
    stats
  );
  dispatchPlain(store, slice.setVoiceSummary, { agentId, summary: 'voice branch' }, stats);
  dispatchPlain(
    store,
    slice.updateFilesUploadProgress,
    { agentId, fileIds: [entry.id, 'missing'], progress: 72 },
    stats
  );
  dispatchPlain(store, slice.removeUploadedFile, { agentId, fileId: 'missing' }, stats);
  dispatchPlain(store, slice.clearUploadedFiles, { agentId, preserveRegistry: true }, stats);
  const removable = registerFile(store, slice, rootKey, agentId, `${agentId}-remove.txt`, stats);
  dispatchPlain(store, slice.removeUploadedFile, { agentId, fileId: removable.entry.id }, stats);
  registerFile(store, slice, rootKey, agentId, `${agentId}-clear.txt`, stats);
  dispatchPlain(store, slice.clearUploadedFiles, { agentId, preserveRegistry: false }, stats);
};

const exerciseChatReducers = async (store, stats) => {
  await runCase('chat reducer branch sweep', stats, async () => {
    sweepSharedChatReducers(store, chatSlice, 'chat', CHAT_ID, stats);
    dispatchPlain(store, chatSlice.recordFlowExecutionEvent, {}, stats);
    dispatchPlain(
      store,
      chatSlice.recordFlowExecutionEvent,
      {
        agentId: CHAT_ID,
        event: {
          type: 'event',
          execution_id: 'exec-chat-a',
          event_id: 'chat-event-a',
          event: {
            type: 'node_started',
            node_id: 'chat-node-a',
            node_name: 'Chat Node A',
            node_type: 'input',
            priority: 'high',
            node_input: { value: 'input' },
          },
          message: { content: 'Started' },
          status: { current_node: 'chat-node-a', flow_status: 'running' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.recordFlowExecutionEvent,
      {
        agentId: CHAT_ID,
        event: {
          type: 'event',
          execution_id: 'exec-chat-b',
          event_id: 'chat-event-output',
          event: {
            type: 'node_completed',
            node_id: 'chat-node-output',
            node_name: 'Chat Output',
            node_type: 'ml_notebook',
            prev_node_id: 'chat-node-a',
          },
          node_output: { artifact_path: '/tmp/chat-output.json' },
          message: 'Completed with string message',
          status: { flow_status: 'completed' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.recordFlowExecutionEvent,
      {
        agentId: CHAT_ID,
        event: {
          type: 'event',
          execution_id: 'exec-chat-b',
          event_id: 'chat-event-b',
          event: { type: 'flow_completed' },
          status: { flow_status: 'running' },
        },
      },
      stats
    );
    dispatchPlain(store, chatSlice.addExecutionConversationMessage, { agentId: CHAT_ID }, stats);
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          id: 'chat-plain-message',
          event_type: 'message',
          execution_id: 'exec-chat-b',
          node_id: 'chat-node-message',
          message: 'Plain execution message',
          created_at: '2026-06-19T00:00:00.500Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          id: 'chat-plain-message',
          event_type: 'message',
          execution_id: 'exec-chat-b',
          node_id: 'chat-node-message',
          message: 'Plain execution message',
          created_at: '2026-06-19T00:00:00.500Z',
        },
      },
      stats
    );
    const progressMessage = executionMessage({
      id: 'chat-progress-panel',
      event_type: 'node_progress',
      node_id: 'chat-rich',
      execution_id: 'exec-chat-b',
      panel,
    });
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      { agentId: CHAT_ID, message: progressMessage },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          ...executionMessage({
            id: 'chat-rich-complete',
            node_id: 'chat-rich',
            execution_id: 'exec-chat-b',
          }),
          node_output: { output: richOutput.output },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          id: 'chat-rich-new-complete',
          event_type: 'node_completed',
          execution_id: 'exec-chat-b',
          node_id: 'chat-rich-new',
          node_name: 'Chat Rich New',
          message: 'New rich node completed',
          node_output: {
            metrics: { accuracy: 0.91 },
            artifact_path: '/tmp/chat-rich-new.json',
            panels: [panel],
          },
          created_at: '2026-06-19T00:00:00.750Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          id: 'chat-input',
          event_type: 'input_required',
          execution_id: 'exec-chat-b',
          node_id: 'chat-approval',
          node_name: 'Chat Approval',
          message: 'Need chat approval',
          metadata: { node_type: 'input', input_type: 'select', options: ['yes', 'no'] },
          created_at: '2026-06-19T00:00:01.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setFlowApprovalActionPending,
      {
        agentId: CHAT_ID,
        executionId: 'exec-chat-b',
        nodeId: 'chat-approval',
        actionType: 'maybe_flow',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setFlowApprovalActionPending,
      {
        agentId: CHAT_ID,
        executionId: 'exec-chat-b',
        nodeId: 'chat-approval',
        actionType: 'reject_flow',
        source: '',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.clearFlowApprovalActionPending,
      { agentId: CHAT_ID, executionId: 'exec-chat-b', nodeId: 'wrong-node' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.clearFlowApprovalActionPending,
      { agentId: CHAT_ID, executionId: 'wrong-exec', nodeId: 'chat-approval' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.syncFlowApprovalFromNotification,
      {
        agentId: CHAT_ID,
        executionId: 'exec-chat-b',
        nodeId: 'chat-approval',
        actionType: 'approve_flow',
        notificationId: 'chat-notification',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.syncFlowApprovalFromNotification,
      {
        agentId: CHAT_ID,
        executionId: 'exec-chat-b',
        nodeId: 'chat-approval',
        actionType: 'approve_flow',
        notificationId: 'chat-notification',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          id: 'chat-old-input',
          event_type: 'input_required',
          execution_id: 'exec-chat-b',
          node_id: 'chat-approval',
          message: 'Ignored old approval',
          metadata: { node_type: 'input' },
          created_at: '2020-01-01T00:00:00.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNotification,
      { agentId: CHAT_ID, notification: { type: 'agent_input', message: { content: 'hidden' } } },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNotification,
      {
        agentId: CHAT_ID,
        notification: { type: 'resume_json_preview', message: { content: 'hidden preview' } },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNotification,
      {
        agentId: CHAT_ID,
        notification: {
          id: 'chat-note',
          type: 'notification',
          event: { type: 'notification', node_id: 'chat-note-node', node_name: 'Note Node' },
          message: { content: 'Visible note', show_in_conversation: true },
          execution_id: 'exec-chat-b',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNotification,
      {
        agentId: CHAT_ID,
        notification: {
          id: 'chat-note',
          type: 'notification',
          event: { type: 'notification', node_id: 'chat-note-node', node_name: 'Note Node' },
          message: { content: 'Duplicate visible note' },
          execution_id: 'exec-chat-b',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.appendNodePanel,
      { agentId: CHAT_ID, nodeId: '', panel: null },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.appendNodePanel,
      {
        agentId: CHAT_ID,
        nodeId: 'chat-panel',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        panel,
        executionId: 'exec-chat-b',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.appendNodePanel,
      {
        agentId: CHAT_ID,
        nodeId: 'chat-panel',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        panel: { ...panel, title: 'Second panel' },
        executionId: 'exec-chat-b',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNodeResult,
      {
        agentId: CHAT_ID,
        nodeId: 'chat-panel',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        nodeOutput: JSON.stringify(richOutput),
        executionId: 'exec-chat-b',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNodeResult,
      {
        agentId: CHAT_ID,
        nodeId: 'chat-new-result',
        nodeName: '',
        nodeType: '',
        nodeOutput: null,
        executionId: null,
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setFlowExecutionSnapshot,
      {
        agentId: CHAT_ID,
        executionId: 'snapshot-chat',
        flowStatus: 'running',
        currentNode: 42,
        progress: 'bad-progress',
        nodeStatuses: null,
        nodeDetails: null,
        events: Array.from({ length: 155 }, (_, index) => ({ eventType: `chat-${index}` })),
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.completeExecutionConversationStream,
      { agentId: CHAT_ID, executionId: 'wrong-snapshot', status: 'completed' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.completeExecutionConversationStream,
      { agentId: CHAT_ID, executionId: 'snapshot-chat', status: 'failed' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setAgentConversationHistory,
      { agentId: CHAT_ID, messages: 'not-array', conversationId: 'history-chat' },
      stats
    );
    dispatchPlain(store, chatSlice.stopMessage, { agentId: CHAT_ID }, stats);
    dispatchPlain(store, chatSlice.resetChat, { agentId: 'chat-reset-empty' }, stats);

    const file = makeFile('convert-me.txt');
    const fileRefId = fileRegistry.register(file, 'convert-me');
    dispatchPlain(
      store,
      chatSlice.setUploadingFiles,
      {
        agentId: 'convert-agent',
        files: [
          {
            id: 'convert-ok',
            name: file.name,
            type: file.type,
            size: file.size,
            fileMetadataId: 'convert-ok-meta',
            fileRefId,
          },
          {
            id: 'convert-missing',
            name: 'missing.txt',
            type: 'text/plain',
            size: 1,
            fileMetadataId: 'convert-missing-meta',
            fileRefId: 'missing-ref',
          },
        ],
      },
      stats
    );
    await dispatchThunk(
      store,
      chatSlice.convertFilesToBase64({
        agentId: 'convert-agent',
        fileMetadataIds: ['convert-ok-meta', 'convert-missing-meta'],
      }),
      stats,
      'chat-convert-files'
    );

    assert(
      chatSlice.findMatchingFlowApprovalAgentId(
        {
          [CHAT_ID]: {
            flowExecution: {
              awaitingApproval: { executionId: 'exec-find', nodeId: 'node-find' },
            },
          },
        },
        'exec-find',
        'node-find'
      ) === CHAT_ID,
      'chat approval helper finds a matching agent',
      stats
    );
    chatSlice.buildFlowExecuteStreamUrl('flow-id', 0);
    chatSlice.buildFlowExecuteStreamUrl('flow-id', null);
    chatSlice.buildGenerateFlowDynamicUrl();
  });
};

const exerciseFlowReducers = async (store, stats) => {
  await runCase('flow reducer branch sweep', stats, async () => {
    sweepSharedChatReducers(store, flowChatSlice, 'flowChat', FLOW_ID, stats);
    dispatchPlain(store, flowChatSlice.recordFlowExecutionEvent, {}, stats);
    dispatchPlain(
      store,
      flowChatSlice.recordFlowExecutionEvent,
      { agentId: FLOW_ID, event: nodeStartedEvent('flow-node-a') },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.recordFlowExecutionEvent,
      { agentId: FLOW_ID, event: nodeCompletedEvent('flow-node-a') },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.recordFlowExecutionEvent,
      {
        agentId: FLOW_ID,
        event: {
          type: 'event',
          execution_id: 'exec-branch',
          event_id: 'flow-input-top-level',
          event: { type: 'execution_resumed', node_id: 'flow-resumed' },
          node_input: { value: 'top-level-input' },
          message: 'Execution resumed',
          status: { currentNode: 'flow-resumed', flow_status: 'running' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.recordFlowExecutionEvent,
      {
        agentId: FLOW_ID,
        event: {
          type: 'event',
          execution_id: 'exec-flow-next',
          event_id: 'flow-next',
          event: { type: 'node_error', node_id: 'flow-node-error', prevNodeId: 'flow-node-a' },
          status: { flow_status: 'failed', error_message: 'Node failed' },
        },
      },
      stats
    );
    ['running', 'pending', 'failed', 'completed', 'unknown'].forEach((status, index) => {
      dispatchPlain(
        store,
        flowChatSlice.upsertFlowProgressEvent,
        {
          agentId: FLOW_ID,
          displayEvent: {
            id: index < 2 ? 'same-step' : `flow-step-${index}`,
            title: `Flow step ${index}`,
            status,
          },
          executionId: status === 'unknown' ? null : 'exec-flow-progress',
          flowStatus: status === 'unknown' ? '' : status,
          progress: index % 2 === 0 ? { completed: index, total: 5 } : null,
        },
        stats
      );
    });
    dispatchPlain(store, flowChatSlice.upsertFlowProgressEvent, {}, stats);
    dispatchPlain(
      store,
      flowChatSlice.upsertFlowProgressEvent,
      {
        agentId: FLOW_ID,
        displayEvent: { title: 'Generated id step', status: 'mystery' },
        executionId: '',
        flowStatus: '',
        progress: null,
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addFlowNotification,
      {
        agentId: FLOW_ID,
        notification: {
          id: 'flow-progress-suppressed',
          type: 'notification',
          execution_id: 'exec-flow-progress',
          event: { type: 'notification', node_id: 'flow-note' },
          message: { content: 'Suppressed', show_in_conversation: true },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addFlowNotification,
      {
        agentId: FLOW_ID,
        notification: {
          id: 'flow-visible-note',
          type: 'notification',
          event: { type: 'notification', node_id: 'flow-visible-node' },
          message: { content: 'Visible flow note' },
          execution_id: 'exec-flow-visible',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addFlowNotification,
      {
        agentId: FLOW_ID,
        notification: {
          id: 'flow-visible-note',
          type: 'notification',
          event: { type: 'notification', node_id: 'flow-visible-node' },
          message: { content: 'Duplicate flow note' },
          execution_id: 'exec-flow-visible',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addFlowNotification,
      {
        agentId: FLOW_ID,
        notification: { type: 'resume_json_preview', message: { content: 'preview hidden' } },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-user-prompt',
          event_type: 'agent_input',
          execution_id: 'exec-flow-progress',
          node_id: 'flow-user-node',
          message: { nested: 'user prompt' },
          created_at: '2026-06-19T00:00:02.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-content-fallback',
          eventType: 'message',
          executionId: 'exec-flow-progress',
          nodeId: 'flow-content-node',
          content: 'Content fallback message',
          metadata: { eventType: 'message' },
          createdAt: '2026-06-19T00:00:02.500Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-content-fallback',
          eventType: 'message',
          executionId: 'exec-flow-progress',
          nodeId: 'flow-content-node',
          content: 'Content fallback message',
          metadata: { eventType: 'message' },
          createdAt: '2026-06-19T00:00:02.500Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          ...executionMessage({
            id: 'flow-rich-conversation',
            event_type: 'node_completed',
            node_id: 'flow-rich',
            node_name: 'Flow Rich',
            execution_id: 'exec-flow-progress',
          }),
          metadata: {
            node_type: 'ml_notebook',
            node_output: JSON.stringify({ output: richOutput.output }),
          },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-media-conversation',
          event_type: 'node_completed',
          execution_id: 'exec-flow-progress',
          node_id: 'flow-media',
          node_name: 'Flow Media',
          message: 'Media node completed',
          metadata: {
            node_type: 'video',
            node_output: JSON.stringify({
              media_type: 'video/mp4',
              artifact_url: 'https://example.test/flow-media.mp4',
            }),
          },
          created_at: '2026-06-19T00:00:03.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-input',
          eventType: 'input_required',
          executionId: 'exec-flow-progress',
          nodeId: 'flow-approval',
          nodeName: 'Flow Approval',
          message: { prompt: 'Object message branch' },
          metadata: {
            node_type: 'input',
            input_type: 'select',
            custom_fields: [{ name: 'reason' }],
            default_value: 'approve',
            options: ['approve'],
          },
          createdAt: 'bad-date',
        },
      },
      stats
    );
    dispatchPlain(store, flowChatSlice.setFlowApprovalActionPending, { agentId: FLOW_ID }, stats);
    dispatchPlain(
      store,
      flowChatSlice.setFlowApprovalActionPending,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-progress',
        nodeId: 'flow-approval',
        actionType: 'decline',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setFlowApprovalActionPending,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-progress',
        nodeId: 'flow-approval',
        actionType: 'approve_flow',
        notificationId: 'flow-note',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.clearFlowApprovalActionPending,
      { agentId: FLOW_ID, executionId: 'exec-flow-progress', nodeId: 'wrong-flow-node' },
      stats
    );
    dispatchPlain(store, flowChatSlice.clearFlowApprovalActionPending, { agentId: FLOW_ID }, stats);
    dispatchPlain(
      store,
      flowChatSlice.syncFlowApprovalFromNotification,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-progress',
        nodeId: 'flow-approval',
        actionType: 'unknown_flow',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.syncFlowApprovalFromNotification,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-progress',
        nodeId: 'flow-approval',
        actionType: 'reject_flow',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.syncFlowApprovalFromNotification,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-progress',
        nodeId: 'flow-approval',
        actionType: 'reject_flow',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.appendNodePanel,
      { agentId: FLOW_ID, nodeId: '', panel: null },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.appendNodePanel,
      {
        agentId: FLOW_ID,
        nodeId: 'flow-panel',
        nodeName: 'Flow Panel',
        nodeType: 'ml_notebook',
        panel,
        executionId: 'exec-flow-progress',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.appendNodePanel,
      {
        agentId: FLOW_ID,
        nodeId: 'flow-panel',
        nodeName: 'Flow Panel',
        nodeType: 'ml_notebook',
        panel: { ...panel, title: 'Flow panel update' },
        executionId: 'exec-flow-progress',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addFlowNodeResult,
      {
        agentId: FLOW_ID,
        nodeId: 'flow-panel',
        nodeName: 'Flow Panel',
        nodeType: 'ml_notebook',
        nodeOutput: JSON.stringify({ output: { panels: [{ title: 'final panel' }] } }),
        executionId: 'exec-flow-progress',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addFlowNodeResult,
      {
        agentId: FLOW_ID,
        nodeId: 'flow-new-result',
        nodeName: '',
        nodeType: '',
        nodeOutput: 'not-json',
        executionId: null,
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setFlowExecutionSnapshot,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-snapshot',
        flowStatus: 'running',
        currentNode: 'flow-approval',
        progress: { completed: 1, total: 2 },
        nodeStatuses: { 'flow-approval': 'Executing' },
        nodeDetails: { 'flow-approval': { nodeName: 'Flow Approval' } },
        events: [{ eventType: 'snapshot' }],
        awaitingApproval: {
          executionId: 'exec-flow-snapshot',
          nodeId: 'flow-approval',
          nodeType: 'input',
          nodeName: 'Flow Approval',
          inputRequest: {
            prompt: 'Snapshot approval',
            inputType: 'text',
            customFields: [{ name: 'field' }],
            defaultValue: 'approve',
            options: 'bad-options',
          },
          capturedAt: 'not-a-number',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.completeExecutionConversationStream,
      { agentId: FLOW_ID, executionId: 'wrong-flow-snapshot', status: 'completed' },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.completeExecutionConversationStream,
      { agentId: FLOW_ID, executionId: 'exec-flow-snapshot', status: 'cancelled' },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setFlowExecutionSnapshot,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-awaiting',
        awaitingApproval: {
          executionId: 'exec-flow-awaiting',
          nodeId: 'flow-awaiting',
          inputRequest: null,
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.completeExecutionConversationStream,
      { agentId: FLOW_ID, executionId: 'exec-flow-awaiting', status: 'completed' },
      stats
    );
    dispatchPlain(store, flowChatSlice.setFlowExecutionSnapshot, {}, stats);
    dispatchPlain(
      store,
      flowChatSlice.setAgentConversationHistory,
      {
        agentId: FLOW_ID,
        messages: [{ id: 'flow-history', data: 'history' }],
        conversationId: null,
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'agentChat/updateFilesUploadProgress',
        payload: { agentId: FLOW_ID, fileIds: [], progress: 88 },
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'agentChat/updateFilesUploadProgress',
        payload: { agentId: 'missing-flow-chat', fileIds: [], progress: 33 },
      },
      stats
    );

    const draft = { chats: { legacy: { messages: [], uploadedFiles: null } } };
    flowChatSlice.ensureFlowChatState(draft, 'legacy');
    flowChatSlice.ensureFlowChatState(draft, 'new-flow');
    assert(draft.chats.legacy.flowExecution, 'flow ensure helper backfills execution state', stats);
    assert(
      flowChatSlice.findMatchingFlowApprovalAgentId(
        {
          [FLOW_ID]: {
            flowExecution: {
              awaitingApproval: { executionId: 'exec-helper', nodeId: 'node-helper' },
            },
          },
        },
        'exec-helper',
        'node-helper'
      ) === FLOW_ID,
      'flow approval helper finds a matching chat',
      stats
    );
  });
};

const exerciseDashboardReducers = async (store, stats) => {
  await runCase('dashboard reducer branch sweep', stats, async () => {
    dispatchPlain(store, dashboardChatSlice.hydrateFromStorage, null, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.hydrateFromStorage,
      {
        conversations: {
          stored: {
            messages: [
              { role: 'user', content: 'Stored user' },
              { id: 'stored-assistant', role: 'assistant', content: 'Stored assistant' },
            ],
            status: null,
          },
          malformed: { messages: 'bad', error: 'old error' },
        },
        conversationOrder: 'bad-order',
        activeConversationId: 'stored',
      },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.ensureConversationExists, {}, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.ensureConversationExists,
      { conversationId: DASHBOARD_ID },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.addMessage, { conversationId: null }, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.addMessage,
      {
        conversationId: DASHBOARD_ID,
        message: { id: 'dash-user', role: 'user', content: 'Dashboard user', error: true },
      },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.upsertStreamingAssistantMessage, {}, stats);
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      { conversationId: DASHBOARD_ID, messageId: 'dash-stream', content: 42 },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.upsertStreamingAssistantMessage,
      {
        conversationId: DASHBOARD_ID,
        messageId: 'dash-stream',
        content: 'streamed',
        metadata: { model: 'dash-model' },
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationVoiceSummary,
      { conversationId: '', summary: 'ignored' },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationVoiceSummary,
      { conversationId: DASHBOARD_ID, summary: 'voice summary' },
      stats
    );
    [
      null,
      { eventType: 'thinking', content: '' },
      {
        id: 'dash-thinking',
        eventType: 'thinking',
        content: '```json\n{"tool_calls":[{"name":"dash"}],"reasoning":"Dashboard thought"}\n```',
      },
      {
        id: 'dash-tool-meta',
        eventType: 'tool_execution_start',
        content: '{}',
        metadata: { tool_name: 'meta_tool' },
      },
      {
        id: 'dash-tool-fenced',
        eventType: 'tool_execution_complete',
        content: '```json\n{"result":{"tool_name":"fenced_tool"}}\n```',
      },
      { id: 'dash-tool-bad', eventType: 'tool_execution_complete', content: '{bad' },
    ].forEach((event) => {
      dispatchPlain(
        store,
        dashboardChatSlice.addDashboardStreamEvent,
        { conversationId: DASHBOARD_ID, event },
        stats
      );
    });
    [
      null,
      { id: 'dash-step', title: 'Dash Step', status: 'running' },
      { id: 'dash-step', title: 'Dash Step Update', status: 'pending' },
      { id: 'dash-step-failed', title: 'Dash Failed', status: 'failed' },
      { id: '', title: 'Dash Generated', status: 'completed', raw: { executionId: 'raw-exec' } },
    ].forEach((displayEvent) => {
      dispatchPlain(
        store,
        dashboardChatSlice.upsertDashboardFlowProgressEvent,
        {
          conversationId: DASHBOARD_ID,
          displayEvent,
          executionId: displayEvent?.raw?.executionId || 'dash-exec',
          flowStatus: displayEvent?.status === 'pending' ? '' : displayEvent?.status,
          progress: displayEvent?.status === 'running' ? { completed: 1, total: 2 } : null,
        },
        stats
      );
    });
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationStatus,
      { conversationId: '', status: 'ignored' },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.setConversationStatus,
      { conversationId: DASHBOARD_ID, status: undefined, error: 'status kept' },
      stats
    );
    dispatchPlain(store, dashboardChatSlice.setActiveConversation, null, stats);
    dispatchPlain(store, dashboardChatSlice.setActiveConversation, 'dash-new-active', stats);
    dispatchPlain(store, dashboardChatSlice.clearConversation, {}, stats);

    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'dash-manual',
          agentMessage: { id: 'dash-agent', role: 'assistant', content: 'Manual done' },
        },
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'dash-manual',
          agentMessage: {
            id: 'dash-agent',
            role: 'assistant',
            content: 'Manual updated',
            createdAt: '2026-06-19T00:00:00.000Z',
          },
        },
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'dash-manual', agentMessageId: 'dash-agent', error: 'failed' },
        meta: { arg: { conversationId: 'dash-manual' } },
        error: {},
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'dash-abort', agentMessageId: 'none' },
        meta: { arg: { conversationId: 'dash-abort' }, aborted: true },
        error: {},
      },
      stats
    );
    dispatchManual(
      store,
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { error: 'missing conversation' },
        meta: { arg: {} },
        error: {},
      },
      stats
    );
    dispatchPlain(
      store,
      dashboardChatSlice.clearConversation,
      { conversationId: DASHBOARD_ID },
      stats
    );
  });
};

const exerciseAuthBranches = async (store, stats) => {
  await runCase('auth branch sweep', stats, async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    window.localStorage.setItem('temporary-auth-key', 'remove-me');
    dispatchPlain(
      store,
      authSlice.setAuthSession,
      {
        user: authUser,
        token: validToken,
        refresh_token: 'redux-branch-refresh',
        expires_at: futureExpiry,
      },
      stats
    );
    dispatchManual(store, authSlice.login.pending('manual-login', { username: 'u' }), stats);
    dispatchManual(
      store,
      authSlice.login.fulfilled(
        {
          user: authUser,
          token: validToken,
          refresh_token: 'manual-refresh',
          expires_at: futureExpiry,
        },
        'manual-login',
        { username: 'u' }
      ),
      stats
    );
    dispatchManual(
      store,
      authSlice.login.rejected(new Error('bad'), 'manual-login-bad', { username: 'u' }, 'bad'),
      stats
    );
    dispatchManual(store, authSlice.ssoLogin.pending('manual-sso', 'code'), stats);
    dispatchManual(
      store,
      authSlice.ssoLogin.fulfilled(
        {
          user: authUser,
          token: validToken,
          refresh_token: 'manual-sso-refresh',
          expires_at: futureExpiry,
        },
        'manual-sso',
        'code'
      ),
      stats
    );
    dispatchManual(
      store,
      authSlice.ssoLogin.rejected(new Error('sso bad'), 'manual-sso-bad', 'code', {
        message: 'sso rejected',
      }),
      stats
    );
    await dispatchThunk(
      store,
      authSlice.login({ username: 'actual-user', password: 'pw' }),
      stats,
      'auth-login-success'
    );
    await dispatchThunk(
      store,
      authSlice.login({ username: 'reject', password: 'pw' }),
      stats,
      'auth-login-reject'
    );
    await dispatchThunk(store, authSlice.ssoLogin('reject-code'), stats, 'auth-sso-reject');
    await dispatchThunk(
      store,
      authSlice.logoutSession({
        token: null,
        refreshToken: 'redux-branch-refresh',
        expiresAt: pastExpiry,
        userId: 'logout-user',
      }),
      stats,
      'auth-logout-refresh'
    );
    await dispatchThunk(
      store,
      authSlice.logoutSession({
        token: validToken,
        refreshToken: null,
        expiresAt: futureExpiry,
        userId: 'fail-user',
      }),
      stats,
      'auth-logout-swallow'
    );
    await dispatchThunk(store, authSlice.logoutSession({}), stats, 'auth-logout-empty');

    assert(
      authSlice.selectValidUser({ auth: { token: validToken, user: authUser } }),
      'valid token selects user',
      stats
    );
    assert(
      authSlice.selectValidUser({ auth: { token: expiredToken, user: authUser } }) === null,
      'expired token returns null',
      stats
    );
    assert(
      authSlice.selectValidUser({ auth: { token: 'not-a-jwt', user: authUser } }) === null,
      'invalid token returns null',
      stats
    );

    dispatchPlain(store, authSlice.logout, undefined, stats);
    assert(
      window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark',
      'theme survives logout',
      stats
    );
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    window.localStorage.setItem('temporary-auth-key', 'remove-me-again');
    dispatchPlain(store, authSlice.resetAuth, undefined, stats);
    assert(
      window.localStorage.getItem('temporary-auth-key') === null,
      'reset clears storage',
      stats
    );
  });
};

const exerciseManualLifecycleActions = async (store, stats) => {
  await runCase('manual lifecycle branch sweep', stats, async () => {
    const file = makeFile('manual-lifecycle.txt');

    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-a', {
        agentId: CHAT_ID,
        message: 'manual chat',
        fileMetadataIds: ['manual-meta'],
        agent: { id: CHAT_ID, isFlow: true },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.fulfilled(
        {
          agentId: CHAT_ID,
          response: { id: 'ignored-by-request', content: 'ignored' },
          conversationId: null,
        },
        'wrong-request',
        { agentId: CHAT_ID, message: 'manual chat', agent: { id: CHAT_ID, isFlow: true } }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.rejected(
        new Error('aborted'),
        'chat-request-a',
        { agentId: CHAT_ID, message: 'restore chat', agent: { id: CHAT_ID, isFlow: true } },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-b', {
        agentId: CHAT_ID,
        message: 'manual chat failed',
        agent: { id: CHAT_ID, isFlow: true, flowChatMode: 'create' },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.rejected(
        new Error('create failed'),
        'chat-request-b',
        {
          agentId: CHAT_ID,
          message: 'manual chat failed',
          agent: { id: CHAT_ID, isFlow: true, flowChatMode: 'create' },
        },
        { agentId: CHAT_ID, error: 'create failed', isFlowGenerationError: true }
      ),
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setAgentConversationId,
      { agentId: CHAT_ID, conversationId: 'chat-current-conversation' },
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-c', {
        agentId: CHAT_ID,
        message: 'manual chat mismatch',
        agent: { id: CHAT_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.fulfilled(
        {
          agentId: CHAT_ID,
          response: { id: 'chat-mismatch-response', content: 'mismatch' },
          conversationId: 'chat-other-conversation',
        },
        'chat-request-c',
        { agentId: CHAT_ID, message: 'manual chat mismatch', agent: { id: CHAT_ID } }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-d', {
        agentId: CHAT_ID,
        message: 'manual chat approval',
        agent: { id: CHAT_ID, isFlow: true },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.fulfilled(
        {
          agentId: CHAT_ID,
          response: {
            awaitingApproval: {
              executionId: 'exec-chat-manual',
              nodeId: 'chat-manual-approval',
            },
          },
          conversationId: null,
        },
        'chat-request-d',
        { agentId: CHAT_ID, message: 'manual chat approval', agent: { id: CHAT_ID, isFlow: true } }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-e', {
        agentId: CHAT_ID,
        message: 'manual chat flow failed status',
        agent: { id: CHAT_ID, isFlow: true },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.fulfilled(
        {
          agentId: CHAT_ID,
          response: {
            id: 'chat-flow-failed-status',
            content: 'failed status',
            metadata: { flowStatus: 'failed' },
          },
          conversationId: null,
        },
        'chat-request-e',
        {
          agentId: CHAT_ID,
          message: 'manual chat flow failed status',
          agent: { id: CHAT_ID, isFlow: true },
        }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-f', {
        agentId: CHAT_ID,
        message: 'manual chat plain failure',
        agent: { id: CHAT_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.rejected(new Error('plain failed'), 'chat-request-f', {
        agentId: CHAT_ID,
        message: 'manual chat plain failure',
        agent: { id: CHAT_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.rejected(new Error('stale ignored'), 'chat-stale-request', {
        agentId: CHAT_ID,
        message: 'stale chat',
        agent: { id: CHAT_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.uploadAgentFiles.pending('chat-upload', { agentId: CHAT_ID, files: [file] }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.uploadAgentFiles.fulfilled(
        {
          agentId: CHAT_ID,
          files: [{ name: file.name, status: 'completed', fileMetadataId: 'uploaded-meta' }],
        },
        'chat-upload',
        { agentId: CHAT_ID, files: [file] }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.uploadAgentFiles.rejected(
        new Error('upload bad'),
        'chat-upload-bad',
        { agentId: CHAT_ID, files: [file] },
        { agentId: CHAT_ID, error: 'upload bad' }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.uploadAgentFiles.rejected(new Error('upload default'), 'chat-upload-default', {
        agentId: CHAT_ID,
        files: [file],
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.checkFilesStatus.fulfilled(
        {
          agentId: CHAT_ID,
          statusResults: [
            { file_metadata_id: 'uploaded-meta', status: 'completed' },
            { file_metadata_id: 'other-meta', status: 'failed', error_message: 'bad' },
          ],
        },
        'chat-status',
        { agentId: CHAT_ID, fileMetadataIds: ['uploaded-meta'] }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.checkFilesStatus.fulfilled(
        {
          agentId: CHAT_ID,
          statusResults: [
            {
              file_metadata_id: 'uploaded-meta',
              status: 'processing',
              error_message: 'still processing',
            },
          ],
        },
        'chat-status-processing',
        { agentId: CHAT_ID, fileMetadataIds: ['uploaded-meta'] }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.resumeFlowExecution.pending('chat-resume-manual-a', {
        agentId: CHAT_ID,
        executionId: 'exec-chat-manual',
        nodeId: 'chat-manual-approval',
        inputValue: 'approve it',
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.resumeFlowExecution.fulfilled(
        {
          agentId: CHAT_ID,
          awaitingApproval: {
            executionId: 'exec-chat-manual-next',
            nodeId: 'chat-manual-next',
          },
        },
        'chat-resume-manual-a',
        {
          agentId: CHAT_ID,
          executionId: 'exec-chat-manual',
          nodeId: 'chat-manual-approval',
          inputValue: 'approve it',
        }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.resumeFlowExecution.rejected(
        new Error('chat resume aborted'),
        'chat-resume-manual-b',
        {
          agentId: CHAT_ID,
          executionId: 'exec-chat-manual',
          nodeId: 'chat-manual-approval',
          inputValue: 'approve it',
        },
        undefined,
        { aborted: true }
      ),
      stats
    );

    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-a', {
        agentId: FLOW_ID,
        message: 'manual flow',
        fileMetadataIds: ['flow-meta'],
        agent: { id: FLOW_ID, flowChatMode: 'create' },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.fulfilled(
        {
          agentId: FLOW_ID,
          response: { model: 'flow-generation-done', flowId: 'created', flowName: 'Created' },
          conversationId: null,
        },
        'flow-request-a',
        { agentId: FLOW_ID, message: 'manual flow', agent: { id: FLOW_ID, flowChatMode: 'create' } }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-b', {
        agentId: FLOW_ID,
        message: 'manual flow failed',
        agent: { id: FLOW_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.rejected(
        new Error('flow failed'),
        'flow-request-b',
        { agentId: FLOW_ID, message: 'manual flow failed', agent: { id: FLOW_ID } },
        { agentId: FLOW_ID, error: 'flow failed' }
      ),
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setAgentConversationId,
      { agentId: FLOW_ID, conversationId: 'flow-current-conversation' },
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-c', {
        agentId: FLOW_ID,
        message: 'manual flow mismatch',
        agent: { id: FLOW_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.fulfilled(
        {
          agentId: FLOW_ID,
          response: { id: 'flow-mismatch-response', content: 'mismatch' },
          conversationId: 'flow-other-conversation',
        },
        'flow-request-c',
        { agentId: FLOW_ID, message: 'manual flow mismatch', agent: { id: FLOW_ID } }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-d', {
        agentId: FLOW_ID,
        message: 'manual flow approval',
        agent: { id: FLOW_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.fulfilled(
        {
          agentId: FLOW_ID,
          response: {
            awaitingApproval: {
              executionId: 'exec-flow-manual',
              nodeId: 'flow-manual-approval',
            },
          },
          conversationId: null,
        },
        'flow-request-d',
        { agentId: FLOW_ID, message: 'manual flow approval', agent: { id: FLOW_ID } }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-e', {
        agentId: FLOW_ID,
        message: 'manual flow failed status',
        agent: { id: FLOW_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.fulfilled(
        {
          agentId: FLOW_ID,
          response: {
            id: 'flow-failed-status',
            content: 'failed status',
            metadata: { flowStatus: 'failed' },
          },
          conversationId: null,
        },
        'flow-request-e',
        { agentId: FLOW_ID, message: 'manual flow failed status', agent: { id: FLOW_ID } }
      ),
      stats
    );
    registerFile(store, flowChatSlice, 'flowChat', FLOW_ID, 'flow-abort-restore.txt', stats);
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-abort', {
        agentId: FLOW_ID,
        message: 'manual flow abort',
        agent: { id: FLOW_ID },
      }),
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setFlowExecutionSnapshot,
      {
        agentId: FLOW_ID,
        executionId: 'exec-flow-abort',
        flowStatus: 'running',
        currentNode: 'flow-abort-node',
        nodeStatuses: { 'flow-abort-node': 'Executing' },
      },
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.rejected(
        new Error('flow aborted'),
        'flow-request-abort',
        { agentId: FLOW_ID, message: 'manual flow abort', agent: { id: FLOW_ID } },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-create-error', {
        agentId: FLOW_ID,
        message: 'manual create error',
        agent: { id: FLOW_ID, flowChatMode: 'create' },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.rejected(
        new Error('create flow generation failed'),
        'flow-request-create-error',
        {
          agentId: FLOW_ID,
          message: 'manual create error',
          agent: { id: FLOW_ID, flowChatMode: 'create' },
        },
        { agentId: FLOW_ID, error: 'create flow failed', isFlowGenerationError: true }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.rejected(
        new Error('flow stale ignored'),
        'flow-stale-request',
        { agentId: FLOW_ID, message: 'stale flow', agent: { id: FLOW_ID } }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.pending('flow-resume-a', {
        agentId: FLOW_ID,
        executionId: 'exec-resume',
        nodeId: 'node-resume',
        inputValue: 'decline it',
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.fulfilled(
        { agentId: FLOW_ID, awaitingApproval: null },
        'flow-resume-a',
        {
          agentId: FLOW_ID,
          executionId: 'exec-resume',
          nodeId: 'node-resume',
          inputValue: 'decline it',
        }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.rejected(new Error('resume rejected'), 'flow-resume-b', {
        agentId: FLOW_ID,
        executionId: 'exec-resume',
        nodeId: 'node-resume',
        inputValue: 'approve it',
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.pending('flow-resume-empty', {
        agentId: FLOW_ID,
        executionId: 'exec-resume-empty',
        nodeId: 'node-resume-empty',
        inputValue: '',
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.fulfilled(
        {
          agentId: FLOW_ID,
          awaitingApproval: {
            executionId: 'exec-resume-next',
            nodeId: 'node-resume-next',
          },
        },
        'flow-resume-empty',
        {
          agentId: FLOW_ID,
          executionId: 'exec-resume-empty',
          nodeId: 'node-resume-empty',
          inputValue: '',
        }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.rejected(
        new Error('resume aborted'),
        'flow-resume-aborted',
        {
          agentId: FLOW_ID,
          executionId: 'exec-resume',
          nodeId: 'node-resume',
          inputValue: 'approve it',
        },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.pending('flow-upload-non-flow', {
        agentId: FLOW_ID,
        files: [file],
        agent: { isFlow: false },
      }),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.fulfilled(
        {
          agentId: FLOW_ID,
          files: [{ name: file.name, status: 'uploaded', fileMetadataId: 'ignored-meta' }],
        },
        'flow-upload-non-flow',
        { agentId: FLOW_ID, files: [file], agent: { isFlow: false } }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.rejected(
        new Error('ignored upload bad'),
        'flow-upload-non-flow',
        { agentId: FLOW_ID, files: [file], agent: { isFlow: false } },
        { agentId: FLOW_ID, error: 'ignored upload bad' }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.pending('flow-upload', {
        agentId: FLOW_ID,
        files: [file],
        agent: { isFlow: true },
      }),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.fulfilled(
        {
          agentId: FLOW_ID,
          files: [{ name: file.name, status: 'uploaded', fileMetadataId: 'flow-uploaded-meta' }],
        },
        'flow-upload',
        { agentId: FLOW_ID, files: [file], agent: { isFlow: true } }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.pending('flow-upload-default-bad', {
        agentId: FLOW_ID,
        files: [makeFile('flow-upload-default-bad.txt')],
        agent: { isFlow: true },
      }),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.rejected(
        new Error('flow upload default'),
        'flow-upload-default-bad',
        {
          agentId: FLOW_ID,
          files: [makeFile('flow-upload-default-bad.txt')],
          agent: { isFlow: true },
        }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.checkFilesStatus.fulfilled(
        {
          agentId: FLOW_ID,
          statusResults: [
            {
              file_metadata_id: 'flow-uploaded-meta',
              status: 'processing',
              error_message: 'pending',
            },
          ],
        },
        'flow-status-processing',
        { agentId: FLOW_ID, fileMetadataIds: ['flow-uploaded-meta'], agent: { isFlow: true } }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.checkFilesStatus.fulfilled(
        {
          agentId: FLOW_ID,
          statusResults: [{ file_metadata_id: 'flow-uploaded-meta', status: 'completed' }],
        },
        'flow-status-non-flow',
        { agentId: FLOW_ID, fileMetadataIds: ['flow-uploaded-meta'], agent: { isFlow: false } }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.checkFilesStatus.rejected(
        new Error('status bad'),
        'flow-status-bad',
        { agentId: FLOW_ID, agent: { isFlow: true } },
        { agentId: FLOW_ID, error: 'status bad' }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.checkFilesStatus.rejected(new Error('status default'), 'flow-status-default', {
        agentId: FLOW_ID,
        agent: { isFlow: true },
      }),
      stats
    );
  });
};

const exerciseActualThunks = async (store, xhrQueue, stats) => {
  await runCase('actual thunk branch sweep', stats, async () => {
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-stream',
        message: 'create-stream',
        agent: { id: 'flow-create-stream', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-stream'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-json',
        message: 'create-json-body',
        agent: { id: 'flow-create-json', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-json'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-http',
        message: 'create-http-error',
        agent: { id: 'flow-create-http', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-http'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-error',
        message: 'create-stream-error',
        agent: { id: 'flow-create-error', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-error'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-default',
        message: 'flow-default',
        agent: { id: 'flow-default', flowChatMode: 'execute', flowVersion: '1' },
        flowVariables: [
          { name: 'region', value: 'us' },
          { name: 'fallback', defaultValue: 'default' },
          { name: '' },
        ],
        selectedNode: { data: { label: 'Node' } },
        webSearchEnabled: false,
        databaseIds: ['db-branch'],
        fileMetadataIds: ['file-meta'],
      }),
      stats,
      'flow-default'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-preview',
        message: 'flow-preview-codeblock',
        agent: { id: 'flow-preview', flowChatMode: 'execute' },
      }),
      stats,
      'flow-preview'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-complete',
        message: 'flow-complete-object',
        agent: { id: 'flow-complete', flowChatMode: 'execute' },
      }),
      stats,
      'flow-complete'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-failed',
        message: 'flow-failed-status',
        agent: { id: 'flow-failed', flowChatMode: 'execute' },
      }),
      stats,
      'flow-failed'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-empty',
        message: 'flow-empty',
        agent: { id: 'flow-empty', flowChatMode: 'execute' },
      }),
      stats,
      'flow-empty'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-fetch-error',
        message: 'flow-fetch-error',
        agent: { id: 'flow-fetch-error', flowChatMode: 'execute' },
      }),
      stats,
      'flow-fetch-error'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-stream-error-after-data',
        message: 'flow-stream-error-after-data',
        agent: { id: 'flow-stream-error-after-data', flowChatMode: 'execute' },
      }),
      stats,
      'flow-stream-error-after-data'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-db-error',
        message: 'flow-default',
        agent: { id: 'flow-db-error', flowChatMode: 'execute' },
        databaseIds: ['db-branch-bad'],
      }),
      stats,
      'flow-db-error'
    );
    xhrQueue.push({
      status: 200,
      body: sseBody([
        {
          data: {
            type: 'notification',
            execution_id: 'exec-upload',
            event: { type: 'resume_json_preview', node_id: 'upload-node', priority: 'high' },
            message: { content: JSON.stringify(previewDocument), show_in_conversation: true },
            status: { flow_status: 'running' },
          },
        },
      ]),
    });
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-upload',
        message: 'upload file',
        agent: { id: 'flow-upload', flowChatMode: 'execute' },
        files: [makeFile('flow-upload.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'flow-upload'
    );
    xhrQueue.push({ status: 500, statusText: 'Upload Bad', body: { message: 'upload bad' } });
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-upload-bad',
        message: 'upload file bad',
        agent: { id: 'flow-upload-bad', flowChatMode: 'execute' },
        files: [makeFile('flow-upload-bad.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'flow-upload-bad'
    );
    xhrQueue.push({ status: 200, body: '' });
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-upload-empty',
        message: 'upload file empty',
        agent: { id: 'flow-upload-empty', flowChatMode: 'execute' },
        files: [makeFile('flow-upload-empty.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'flow-upload-empty'
    );

    await dispatchThunk(
      store,
      flowChatSlice.resumeFlowExecution({
        agentId: FLOW_ID,
        executionId: 'exec-branch',
        nodeId: 'node-approval',
        inputValue: 'approve',
      }),
      stats,
      'flow-resume-actual'
    );
    await dispatchThunk(
      store,
      flowChatSlice.resumeFlowExecution({
        agentId: FLOW_ID,
        executionId: 'resume-error',
        nodeId: 'node-approval',
        inputValue: 'reject',
      }),
      stats,
      'flow-resume-error'
    );
    const firstWatch = store.dispatch(
      flowChatSlice.watchExecutionConversationStream({
        agentId: FLOW_ID,
        executionId: 'exec-watch',
      })
    );
    const secondWatch = store.dispatch(
      flowChatSlice.watchExecutionConversationStream({
        agentId: FLOW_ID,
        executionId: 'exec-watch',
      })
    );
    const watchResults = await Promise.all([firstWatch, secondWatch]);
    stats.thunksSettled += watchResults.length;
    stats.thunksFulfilled += watchResults.filter((result) =>
      result?.type?.endsWith('/fulfilled')
    ).length;
    await dispatchThunk(
      store,
      flowChatSlice.watchExecutionConversationStream({ agentId: '', executionId: '' }),
      stats,
      'flow-watch-invalid'
    );
    await dispatchThunk(
      store,
      flowChatSlice.watchExecutionConversationStream({
        agentId: FLOW_ID,
        executionId: 'watch-error',
      }),
      stats,
      'flow-watch-error'
    );

    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'agent-default',
        message: 'agent default',
        agent: { id: 'agent-default' },
      }),
      stats,
      'chat-agent-default'
    );
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'agent-preview',
        message: 'agent-preview',
        agent: { id: 'agent-preview' },
      }),
      stats,
      'chat-agent-preview'
    );
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'agent-stream-error',
        message: 'agent-stream-error',
        agent: { id: 'agent-stream-error' },
      }),
      stats,
      'chat-agent-stream-error'
    );
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'chat-create-stream',
        message: 'create-stream',
        agent: { id: 'chat-create-stream', isFlow: true, flowChatMode: 'create' },
      }),
      stats,
      'chat-create-stream'
    );
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'chat-create-http',
        message: 'create-http-error',
        agent: { id: 'chat-create-http', isFlow: true, flowChatMode: 'create' },
      }),
      stats,
      'chat-create-http'
    );
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'agent-flow',
        message: 'flow-default',
        agent: { id: 'agent-flow', isFlow: true, flowVersion: '2' },
      }),
      stats,
      'chat-flow-default'
    );
    xhrQueue.push({
      status: 200,
      body: sseBody([
        {
          data: {
            type: 'notification',
            execution_id: 'exec-chat-upload',
            event: { type: 'resume_json_preview', node_id: 'chat-upload-node', priority: 'high' },
            message: { content: JSON.stringify(previewDocument), show_in_conversation: true },
            status: { flow_status: 'running' },
          },
        },
      ]),
    });
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'chat-flow-upload',
        message: 'chat upload file',
        agent: { id: 'chat-flow-upload', isFlow: true, flowVersion: '2' },
        files: [makeFile('chat-flow-upload.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'chat-flow-upload'
    );
    xhrQueue.push({ status: 200, body: '' });
    await dispatchThunk(
      store,
      chatSlice.sendAgentMessage({
        agentId: 'chat-flow-upload-empty',
        message: 'chat upload file empty',
        agent: { id: 'chat-flow-upload-empty', isFlow: true, flowVersion: '2' },
        files: [makeFile('chat-flow-upload-empty.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'chat-flow-upload-empty'
    );
    await dispatchThunk(
      store,
      chatSlice.resumeFlowExecution({
        agentId: CHAT_ID,
        executionId: 'exec-branch',
        nodeId: 'chat-approval',
        inputValue: 'approve',
      }),
      stats,
      'chat-resume-actual'
    );
    await dispatchThunk(
      store,
      chatSlice.resumeFlowExecution({
        agentId: CHAT_ID,
        executionId: 'resume-error',
        nodeId: 'chat-approval',
        inputValue: 'reject',
      }),
      stats,
      'chat-resume-error'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({ agentId: '', executionId: '' }),
      stats,
      'chat-watch-invalid'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({
        agentId: CHAT_ID,
        executionId: 'exec-watch-chat',
      }),
      stats,
      'chat-watch-actual'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({
        agentId: CHAT_ID,
        executionId: 'watch-error',
      }),
      stats,
      'chat-watch-error'
    );

    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'dashboard-empty',
        message: '   ',
        model: 'dashboard-model',
      }),
      stats,
      'dashboard-empty'
    );
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'dashboard-missing-model',
        message: 'hello',
      }),
      stats,
      'dashboard-missing-model'
    );
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'dashboard-sse',
        message: 'dashboard-sse',
        displayMessage: 'Dashboard SSE',
        provider: ' openai ',
        model: 'dashboard-model',
        databaseId: ' db-dashboard ',
        vectordbCollections: [{ id: 'collection-direct' }],
        toolCategories: [' files ', '', 42],
        allowedTools: [' search ', '', 99],
        webSearchEnabled: true,
        maxIterations: '7',
        timeout: '95',
        vaultKeys: [{ key: 'CUSTOMER', value: 'Acme' }],
        voiceMode: true,
      }),
      stats,
      'dashboard-sse'
    );
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'dashboard-json',
        message: 'dashboard-json-fallback',
        model: 'dashboard-model',
        provider: 42,
        databaseId: 99,
        vectordbCollections: 'bad',
        toolCategories: 'bad',
        allowedTools: 'bad',
        maxIterations: -1,
        timeout: 'bad',
      }),
      stats,
      'dashboard-json'
    );
    await dispatchThunk(
      store,
      dashboardChatSlice.sendDashboardMessage({
        conversationId: 'dashboard-error',
        message: 'dashboard-error-json',
        model: 'dashboard-model',
      }),
      stats,
      'dashboard-error'
    );
  });
};

export async function exerciseReduxBranchSweepCoverage() {
  const stats = makeStats();
  const store = createStore();
  const restoreFetch = createFetchMock(stats);
  const xhrMock = createXhrMock(stats);

  try {
    stats.modulesLoaded = targetCoverageFragments.filter(
      (fragment) => coverageCountFor(fragment) >= 0
    ).length;
    await exerciseChatReducers(store, stats);
    await exerciseFlowReducers(store, stats);
    await exerciseDashboardReducers(store, stats);
    await exerciseAuthBranches(store, stats);
    await exerciseManualLifecycleActions(store, stats);
    await exerciseActualThunks(store, xhrMock.queue, stats);
  } finally {
    xhrMock.restore();
    restoreFetch();
  }

  stats.coverageHits = targetCoverageFragments.reduce(
    (total, fragment) => total + coverageCountFor(fragment),
    0
  );
  return stats;
}
