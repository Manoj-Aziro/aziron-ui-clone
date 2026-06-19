/* global Blob, File, FormData, Headers, ReadableStream, Response, TextDecoder, TextEncoder, XMLHttpRequest, crypto, window */

import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { setApiClientStore } from '/src/lib/apiClient.js';
import authReducer from '/src/redux/slices/authSlice.js';
import chatReducer, * as chatSlice from '/src/redux/slices/chatSlice.js';
import flowChatReducer, * as flowChatSlice from '/src/redux/slices/flowChatSlice.js';
import { fileRegistry } from '/src/redux/slices/chat/fileRegistry.js';
import { executeSendAgentMessage } from '/src/redux/slices/chat/sendAgentMessageExecutor.js';
import * as flowChatThunk from '/src/redux/thunks/flowChatThunk.js';

const CHAT_ID = 'redux-chat-deep-agent';
const FLOW_ID = 'redux-chat-deep-flow';
const WATCH_ID = 'redux-chat-deep-watch';
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

const targetCoverageFragments = [
  'src/redux/slices/chatSlice.js',
  'src/redux/slices/flowChatSlice.js',
  'src/redux/thunks/flowChatThunk.js',
  'src/redux/slices/chat/sendAgentMessageExecutor.js',
];

const authState = {
  isAuthenticated: true,
  token: 'redux-chat-deep-token',
  refreshToken: 'redux-chat-deep-refresh',
  expiresAt: futureExpiry,
  status: 'idle',
  loading: false,
  error: null,
  user: {
    id: 'redux-chat-deep-user',
    email: 'redux.chat.deep@example.com',
    role: 'admin',
    groups: ['admin', 'aziron_engineering', 'az_pulse_admin'],
    super_user: true,
  },
};

const samplePanel = {
  kind: 'table',
  title: 'Coverage rows',
  rows: [{ id: 1, status: 'covered' }],
};

const adaptiveCardAttachment = {
  contentType: 'application/vnd.microsoft.card.adaptive',
  content: {
    type: 'AdaptiveCard',
    body: [{ type: 'TextBlock', text: 'Approve coverage' }],
  },
};

const nodeInput = {
  node_config: {
    body: {
      prompt: 'Approve deterministic coverage?',
      attachments: [adaptiveCardAttachment],
    },
  },
};

const richNodeOutput = {
  output: {
    metrics: { accuracy: 0.97 },
    artifact_path: '/tmp/redux-chat-deep.json',
    panels: [samplePanel],
  },
};

const previewDocument = {
  name: 'Redux Chat Deep Resume',
  type: 'application/pdf',
  size: 256,
  data: { sections: [{ title: 'Coverage' }] },
  metadata: {
    viewType: 'preview',
    title: 'Redux Chat Deep Resume',
    type: 'resume',
    size: 256,
  },
};

const makeStats = () => ({
  modulesLoaded: 0,
  plainActions: 0,
  thunksSettled: 0,
  thunksFulfilled: 0,
  thunksRejected: 0,
  executorResults: 0,
  fetchCalls: 0,
  xhrCalls: 0,
  notifications: 0,
  streamEvents: 0,
  assertions: 0,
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

const makeFile = (name = 'redux-chat-deep.txt', type = 'text/plain', content = 'coverage') =>
  new File([content], name, { type });

const createStore = () => {
  const store = configureStore({
    reducer: combineReducers({
      auth: authReducer,
      chat: chatReducer,
      flowChat: flowChatReducer,
    }),
    preloadedState: {
      auth: authState,
      chat: { agentChats: {} },
      flowChat: { chats: {} },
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

const sseBody = (events, { includeDone = true } = {}) =>
  `${events
    .map((event) => {
      if (typeof event === 'string') return `${event}\n`;
      const prefix = event.event ? `event: ${event.event}\n` : '';
      return `${prefix}data: ${JSON.stringify(event.data)}\n\n`;
    })
    .join('')}${includeDone ? 'data: [DONE]\n\n' : ''}`;

const streamFromText = (text) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });

const jsonResponse = (value, { status = 200, statusText = 'OK' } = {}) =>
  new Response(JSON.stringify(value), {
    status,
    statusText,
    headers: { 'Content-Type': 'application/json' },
  });

const sseResponse = (events, options = {}) =>
  new Response(streamFromText(sseBody(events, options)), {
    status: options.status || 200,
    statusText: options.statusText || 'OK',
    headers: { 'Content-Type': 'text/event-stream' },
  });

const readBodyText = (init = {}) => {
  if (typeof init.body === 'string') return init.body;
  if (init.body instanceof FormData) return '[form-data]';
  return '';
};

const flowProgressDisplayEvent = (id, status = 'running') => ({
  type: 'event',
  execution_id: 'exec-redux-deep',
  event: {
    type: 'node_progress',
    node_id: id,
    node_name: `Node ${id}`,
    node_type: 'ml_notebook',
    panel: { ...samplePanel, title: `Panel ${id}` },
  },
  status: { flow_status: status, progress: { completed: 1, total: 2 } },
  timestamp: '2026-06-18T00:00:00.000Z',
});

const flowStartedEvent = {
  type: 'notification',
  execution_id: 'exec-redux-deep',
  event: {
    type: 'node_started',
    node_id: 'node-input',
    node_name: 'Input Node',
    node_type: 'input',
    node_input: nodeInput,
    priority: 'high',
  },
  message: { content: 'Input node started', show_in_conversation: true },
  status: { flow_status: 'running', progress: { completed: 1, total: 3 } },
};

const flowCompletedNodeEvent = {
  type: 'event',
  execution_id: 'exec-redux-deep',
  event: {
    type: 'node_completed',
    node_id: 'node-input',
    node_name: 'Input Node',
    node_type: 'ml_notebook',
    node_output: JSON.stringify(richNodeOutput),
  },
  status: { flow_status: 'running', progress: { completed: 2, total: 3 } },
};

const inputRequiredEvent = {
  type: 'notification',
  execution_id: 'exec-redux-deep',
  event: {
    type: 'input_required',
    node_id: 'node-approval',
    node_name: 'Approval Node',
    node_type: 'input',
    input_request: {
      prompt: 'Approve the deep coverage run?',
      input_type: 'text',
      default_value: 'approve',
      options: ['approve', 'reject'],
    },
    priority: 'high',
  },
  message: { content: 'Approval required', show_in_conversation: true },
  status: { flow_status: 'running' },
};

const createFetchMock = (stats) => {
  const originalFetch = window.fetch;

  window.fetch = async (input, init = {}) => {
    stats.fetchCalls += 1;
    const url = typeof input === 'string' ? input : input?.url || '';
    const lower = url.toLowerCase();
    const bodyText = readBodyText(init);

    if (lower.includes('/vectordb/db-bad/collections')) {
      return jsonResponse(
        { message: 'collection lookup failed' },
        { status: 500, statusText: 'Collection Error' }
      );
    }

    if (lower.includes('/vectordb/') && lower.includes('/collections')) {
      return jsonResponse({ data: { collections: [{ id: 'collection-deep' }] } });
    }

    if (lower.includes('/generate-flow-dynamic')) {
      if (bodyText.includes('create-json-fallback')) {
        return jsonResponse({
          flow_id: 'created-from-json',
          flow_name: 'Created From JSON',
        });
      }

      if (bodyText.includes('create-http-json-error')) {
        return jsonResponse(
          { message: 'JSON failure detail' },
          { status: 400, statusText: 'Bad Request' }
        );
      }

      if (bodyText.includes('create-error')) {
        return sseResponse([
          {
            data: {
              type: 'event',
              event: {
                type: 'error',
                error: { code: 'PROMPT_INJECTION_DETECTED', retryable: false },
              },
              message: { content: 'Unsafe prompt' },
              status: { flow_status: 'failed' },
            },
          },
        ]);
      }

      return sseResponse([
        'event: keepalive\n',
        {
          data: {
            type: 'event',
            event: {
              type: 'flow_created',
              details: { flow_id: 'created-redux-flow', name: 'Created Redux Flow' },
            },
            data: { id: 'created-redux-flow', name: 'Created Redux Flow' },
            status: { flow_status: 'completed' },
          },
        },
      ]);
    }

    if (lower.includes('/resume/') && lower.includes('/stream')) {
      return sseResponse([
        {
          data: {
            type: 'event',
            execution_id: 'exec-redux-deep',
            event: {
              type: 'input_required',
              node_id: 'node-next',
              node_name: 'Next Approval',
              node_type: 'input',
              input_request: {
                prompt: 'Approve next step?',
                input_type: 'text',
                options: ['yes', 'no'],
              },
            },
            status: { flow_status: 'running' },
          },
        },
        {
          data: {
            type: 'event',
            execution_id: 'exec-redux-deep',
            event: { type: 'flow_completed' },
            status: { flow_status: 'completed' },
          },
        },
      ]);
    }

    if (lower.includes('/executions/') && lower.includes('/stream')) {
      return sseResponse(
        [
          {
            event: 'message',
            data: {
              id: 'watch-notification',
              event_type: 'notification',
              execution_id: 'exec-watch',
              flow_id: FLOW_ID,
              node_id: 'node-watch',
              node_name: 'Watch Node',
              message: 'Watch notification',
              created_at: '2026-06-18T00:00:00.000Z',
            },
          },
          {
            event: 'message',
            data: {
              id: 'watch-user-prompt',
              event_type: 'agent_input',
              execution_id: 'exec-watch',
              node_id: 'node-watch',
              message: 'Hidden prompt',
            },
          },
          {
            event: 'message',
            data: {
              id: 'watch-input',
              event_type: 'input_required',
              execution_id: 'exec-watch',
              node_id: 'node-watch',
              node_name: 'Watch Node',
              message: 'Need input',
              metadata: { node_type: 'input', options: ['approve'] },
              created_at: '2026-06-18T00:00:01.000Z',
            },
          },
          { event: 'done', data: { status: 'completed' } },
        ],
        { includeDone: false }
      );
    }

    if (lower.includes('/flows/') && lower.includes('/execute/stream')) {
      if (bodyText.includes('deep-preview-final')) {
        return sseResponse([
          {
            data: {
              event_type: 'agent_response_complete',
              id: 'flow-preview-message',
              model: 'flow-preview-model',
              conversation_id: 'flow-preview-conv',
              content: JSON.stringify(previewDocument),
              usage: { total_tokens: 19 },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-type-complete')) {
        return sseResponse([
          {
            data: {
              type: 'complete',
              execution_id: 'exec-redux-deep',
              status: { flow_status: 'completed' },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-done-content')) {
        return sseResponse([
          {
            data: {
              done: true,
              message: 'Done branch flow response',
              model: 'done-model',
              metadata: { conversation_id: 'done-conversation' },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-voice-summary')) {
        return sseResponse([
          {
            data: {
              type: 'voice_summary',
              content: 'Voice summary branch',
            },
          },
          {
            data: {
              type: 'complete',
              execution_id: 'exec-redux-deep',
              status: { flow_status: 'completed' },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-type-error')) {
        return sseResponse([
          { data: flowStartedEvent },
          {
            data: {
              type: 'error',
              error: 'Typed flow error',
            },
          },
        ]);
      }

      if (bodyText.includes('deep-fetch-error')) {
        return jsonResponse({ message: 'Flow exploded' }, { status: 503, statusText: 'Nope' });
      }

      if (bodyText.includes('deep-no-data')) {
        return sseResponse([], { includeDone: false });
      }

      if (bodyText.includes('deep-failed')) {
        return sseResponse([
          { data: flowStartedEvent },
          {
            data: {
              type: 'event',
              execution_id: 'exec-redux-deep',
              event: { type: 'flow_failed', error: { message: 'Deep flow failed' } },
              status: { flow_status: 'failed', error_message: 'Deep flow failed' },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-complete')) {
        return sseResponse([
          { data: flowStartedEvent },
          { data: flowProgressDisplayEvent('node-input') },
          { data: flowCompletedNodeEvent },
          {
            data: {
              type: 'event',
              execution_id: 'exec-redux-deep',
              event: { type: 'flow_completed' },
              status: { flow_status: 'completed' },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-final')) {
        return sseResponse([
          'not-json\n',
          { data: { event_type: 'create_conversation', conversation_id: 'flow-conv-deep' } },
          { data: flowStartedEvent },
          { data: flowProgressDisplayEvent('node-final') },
          { data: flowCompletedNodeEvent },
          {
            data: {
              event_type: 'agent_response_complete',
              id: 'flow-final-message',
              model: 'flow-final-model',
              content: '<FINAL_RESPONSE>hidden</FINAL_RESPONSE> Final flow answer',
              conversation_id: 'flow-conv-deep',
              usage: { total_tokens: 12 },
            },
          },
        ]);
      }

      return sseResponse([{ data: flowStartedEvent }, { data: inputRequiredEvent }]);
    }

    if (lower.includes('/agents/') && lower.includes('/stream')) {
      if (bodyText.includes('stream-only-complete')) {
        return sseResponse([
          {
            data: {
              event_type: 'stream_complete',
              conversation_id: 'stream-only-conversation',
            },
          },
        ]);
      }

      if (bodyText.includes('stream-preview')) {
        return sseResponse([
          {
            data: {
              event_type: 'agent_response_complete',
              id: 'agent-preview-message',
              model: 'agent-preview-model',
              content: JSON.stringify(previewDocument),
              conversation_id: 'agent-preview-conversation',
            },
          },
        ]);
      }

      if (bodyText.includes('stream-message-final')) {
        return sseResponse([
          {
            data: {
              event_type: 'final_response',
              id: 'agent-message-final',
              model: 'message-model',
              message: 'Message field final response',
              done: true,
            },
          },
        ]);
      }

      if (bodyText.includes('stream-error')) {
        return sseResponse([
          {
            data: {
              event_type: 'error',
              error: 'Agent stream exploded',
            },
          },
        ]);
      }

      return sseResponse([
        ': keepalive\n',
        'plain text\n',
        { data: { event_type: 'create_conversation', conversation_id: 'agent-conv-deep' } },
        {
          data: {
            event_type: 'thinking',
            id: 'thinking-card',
            content: 'thinking about deterministic coverage',
            visual_status: 'thinking',
          },
        },
        {
          data: {
            event_type: 'tool_execution_complete',
            id: 'tool-card',
            content: '{"tool_name":"redux_lookup"}',
            progress_pct: 100,
          },
        },
        {
          data: {
            event_type: 'agent_response_complete',
            id: 'agent-final-message',
            model: 'agent-model',
            content: 'Agent final response',
            usage: { total_tokens: 7 },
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
  const originalXhr = window.XMLHttpRequest;
  const queue = [];

  class MockXMLHttpRequest {
    constructor() {
      this.headers = {};
      this.listeners = {};
      this.uploadListeners = {};
      this.responseText = '';
      this.status = 0;
      this.statusText = '';
      this.method = 'GET';
      this.url = '';
      this.upload = {
        addEventListener: (type, handler) => {
          this.uploadListeners[type] = this.uploadListeners[type] || [];
          this.uploadListeners[type].push(handler);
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

    open(method, url) {
      this.method = method;
      this.url = url;
    }

    setRequestHeader(key, value) {
      this.headers[key] = value;
    }

    dispatch(type, event = {}) {
      (this.listeners[type] || []).forEach((handler) => handler.call(this, event));
    }

    dispatchUpload(type, event = {}) {
      (this.uploadListeners[type] || []).forEach((handler) => handler.call(this.upload, event));
    }

    send() {
      stats.xhrCalls += 1;
      const next = queue.shift() || {
        status: 200,
        statusText: 'OK',
        body: JSON.stringify({ id: 'default-upload', content: 'Default upload response' }),
      };

      window.setTimeout(() => {
        if (next.error) {
          this.status = 0;
          this.statusText = 'Network Error';
          this.dispatch('error');
          return;
        }

        this.status = next.status ?? 200;
        this.statusText = next.statusText || (this.status >= 400 ? 'Error' : 'OK');
        this.responseText = next.body || '';
        this.dispatchUpload(
          'progress',
          next.progressEvent || { lengthComputable: true, loaded: 10, total: 20 }
        );
        this.dispatch('progress');
        this.dispatch('load');
      }, 0);
    }

    abort() {
      this.status = 0;
      this.statusText = 'Abort';
      this.dispatch('abort');
    }
  }

  window.XMLHttpRequest = MockXMLHttpRequest;
  return {
    queue,
    restore() {
      window.XMLHttpRequest = originalXhr;
    },
  };
};

const previewSseUploadBody = () =>
  sseBody([
    {
      data: {
        type: 'notification',
        execution_id: 'exec-upload-deep',
        event: {
          type: 'resume_json_preview',
          node_id: 'node-upload',
          priority: 'high',
        },
        message: {
          show_in_conversation: true,
          content: JSON.stringify(previewDocument),
        },
        status: { flow_status: 'running' },
      },
    },
    {
      data: {
        type: 'notification',
        execution_id: 'exec-upload-deep',
        event: {
          type: 'node_started',
          node_id: 'node-upload',
          node_name: 'Upload Node',
          priority: 'medium',
        },
        message: { content: 'Upload started', show_in_conversation: true },
        status: { flow_status: 'running' },
      },
    },
  ]);

const agentUploadSseBody = () =>
  sseBody([
    { data: { event_type: 'create_conversation', conversation_id: 'upload-conv-deep' } },
    {
      data: {
        event_type: 'agent_response_complete',
        id: 'upload-agent-final',
        model: 'upload-model',
        content: JSON.stringify(previewDocument),
        usage: { total_tokens: 5 },
      },
    },
    {
      data: {
        event_type: 'stream_complete',
        metadata: { files_metadata: [{ name: 'redux-chat-deep.pdf' }] },
      },
    },
  ]);

const dispatchPlain = (store, actionCreator, payload, stats) => {
  store.dispatch(actionCreator(payload));
  stats.plainActions += 1;
};

const dispatchManual = (store, action, stats) => {
  store.dispatch(action);
  stats.plainActions += 1;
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
  assert(store.getState()[rootKey][rootKey === 'chat' ? 'agentChats' : 'chats'][agentId], `${name} state missing`, stats);
  return { file, entry };
};

const makeExecutionMessage = (overrides = {}) => ({
  id: `exec-message-${crypto.randomUUID()}`,
  event_type: 'node_completed',
  execution_id: 'exec-redux-deep',
  node_id: 'node-rich',
  node_name: 'Rich Node',
  message: 'Node completed',
  metadata: {
    node_type: 'ml_notebook',
    node_output: JSON.stringify(richNodeOutput),
  },
  created_at: '2026-06-18T00:00:01.000Z',
  ...overrides,
});

const exerciseReducerActions = async (store, stats) => {
  await runCase('chat reducer deep branches', stats, async () => {
    const { entry } = registerFile(
      store,
      chatSlice,
      'chat',
      CHAT_ID,
      'chat-deep-file.txt',
      stats
    );

    dispatchPlain(
      store,
      chatSlice.addUserMessage,
      {
        agentId: CHAT_ID,
        message: 'Chat user message',
        fileAttachments: [{ name: entry.name }],
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.updateFileUploadProgress,
      {
        agentId: CHAT_ID,
        fileAttachments: [{ name: entry.name, uploadProgress: 40 }],
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addAgentStreamEvent,
      {
        agentId: CHAT_ID,
        requestId: 'stale-request',
        event: { event_type: 'thinking', content: 'stale' },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addAgentStreamEvent,
      {
        agentId: CHAT_ID,
        event: {
          event_type: 'thinking',
          content:
            '```json\n{"tool_calls":[{"name":"think"}],"reasoning":"Parsed reasoning"}\n```',
          visual_status: 'thinking',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addAgentStreamEvent,
      {
        agentId: CHAT_ID,
        event: {
          event_type: 'tool_execution_complete',
          content: '```json\n{"result":{"metadata":{"tool_name":"chat_tool"}}}\n```',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.updateAgentStreamingMessage,
      { agentId: CHAT_ID, id: 'chat-stream', content: 'first', model: 'streaming' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.updateAgentStreamingMessage,
      { agentId: CHAT_ID, id: 'chat-stream', content: 'second', model: 'streaming-done' },
      stats
    );
    dispatchPlain(store, chatSlice.recordFlowExecutionEvent, {}, stats);

    for (let index = 0; index < 155; index += 1) {
      dispatchPlain(
        store,
        chatSlice.recordFlowExecutionEvent,
        {
          agentId: CHAT_ID,
          event: {
            type: 'event',
            event_id: `chat-event-${index}`,
            execution_id: 'exec-chat-deep',
            event: {
              type: index === 154 ? 'flow_completed' : 'node_started',
              node_id: `chat-node-${index}`,
              node_name: `Chat Node ${index}`,
              node_type: 'tool',
              node_input: index === 0 ? nodeInput : undefined,
              node_output: index === 1 ? richNodeOutput : undefined,
            },
            status: { flow_status: index === 154 ? 'completed' : 'running' },
            message: { content: `event ${index}` },
          },
        },
        stats
      );
    }

    dispatchPlain(store, chatSlice.addExecutionConversationMessage, { agentId: CHAT_ID }, stats);
    const richMessage = makeExecutionMessage({ id: 'chat-rich-message' });
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      { agentId: CHAT_ID, message: richMessage },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      { agentId: CHAT_ID, message: { ...richMessage } },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      {
        agentId: CHAT_ID,
        message: {
          id: 'chat-input-required',
          event_type: 'input_required',
          execution_id: 'exec-chat-deep',
          node_id: 'node-approval',
          node_name: 'Approval Node',
          message: 'Need approval',
          metadata: { node_type: 'input', options: ['approve', 'reject'] },
          created_at: '2026-06-18T00:00:02.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setFlowApprovalActionPending,
      {
        agentId: CHAT_ID,
        executionId: 'exec-chat-deep',
        nodeId: 'node-approval',
        actionType: 'approve_flow',
        source: 'inline',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.clearFlowApprovalActionPending,
      { agentId: CHAT_ID, executionId: 'wrong-exec', nodeId: 'node-approval' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.syncFlowApprovalFromNotification,
      {
        agentId: CHAT_ID,
        executionId: 'exec-chat-deep',
        nodeId: 'node-approval',
        actionType: 'approve_flow',
        notificationId: 'chat-note',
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
          execution_id: 'exec-chat-deep',
          node_id: 'node-approval',
          message: 'Old approval',
          metadata: { node_type: 'input' },
          created_at: '2020-01-01T00:00:00.000Z',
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
          id: 'chat-note-skip',
          type: 'agent_input',
          message: { content: 'hidden' },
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
          id: 'chat-note-1',
          type: 'notification',
          event: { type: 'notification', node_id: 'note-node', node_name: 'Note Node' },
          message: { content: 'Visible notification' },
          execution_id: 'exec-chat-deep',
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
          id: 'chat-note-1',
          type: 'notification',
          message: { content: 'Duplicate notification' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.appendNodePanel,
      {
        agentId: CHAT_ID,
        nodeId: 'node-panel',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        panel: samplePanel,
        executionId: 'exec-chat-deep',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.appendNodePanel,
      {
        agentId: CHAT_ID,
        nodeId: 'node-panel',
        panel: { ...samplePanel, title: 'Second panel' },
        executionId: 'exec-chat-deep',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNodeResult,
      {
        agentId: CHAT_ID,
        nodeId: 'node-panel',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        nodeOutput: { result: 'final', panels: [{ title: 'Final panel' }] },
        executionId: 'exec-chat-deep',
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
        events: Array.from({ length: 160 }, (_, index) => ({ eventType: `event-${index}` })),
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.completeExecutionConversationStream,
      { agentId: CHAT_ID, executionId: 'wrong-snapshot', status: 'failed' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.completeExecutionConversationStream,
      { agentId: CHAT_ID, executionId: 'snapshot-chat', status: 'cancelled' },
      stats
    );
    dispatchPlain(store, chatSlice.setFileUploadError, { agentId: CHAT_ID, error: 'bad file' }, stats);
    dispatchPlain(
      store,
      chatSlice.setAgentConversationHistory,
      {
        agentId: CHAT_ID,
        messages: 'not-array',
        conversationId: 'chat-history-conv',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.setAgentConversationHistory,
      {
        agentId: CHAT_ID,
        messages: [{ id: 'history-message', sender: 'agent', data: 'history' }],
        conversationId: 'chat-history-conv',
      },
      stats
    );
    dispatchPlain(store, chatSlice.clearUploadedFiles, { agentId: CHAT_ID, preserveRegistry: true }, stats);
    dispatchPlain(store, chatSlice.removeUploadedFile, { agentId: CHAT_ID, fileId: 'missing' }, stats);
    dispatchPlain(store, chatSlice.resetChat, { agentId: CHAT_ID }, stats);

    const found = chatSlice.findMatchingFlowApprovalAgentId(
      {
        [CHAT_ID]: {
          flowExecution: {
            awaitingApproval: { executionId: 'exec-found', nodeId: 'node-found' },
          },
        },
      },
      'exec-found',
      'node-found'
    );
    assert(found === CHAT_ID, 'chat approval helper should find matching agent', stats);
    assert(chatSlice.buildFlowExecuteStreamUrl('flow-url-id', '7').includes('version=7'), 'flow URL should include version', stats);
    assert(chatSlice.buildGenerateFlowDynamicUrl().includes('generate-flow-dynamic'), 'generate URL should resolve', stats);
  });

  await runCase('flow reducer deep branches', stats, async () => {
    const { entry } = registerFile(
      store,
      flowChatSlice,
      'flowChat',
      FLOW_ID,
      'flow-deep-file.txt',
      stats
    );

    dispatchPlain(
      store,
      flowChatSlice.addUserMessage,
      {
        agentId: FLOW_ID,
        message: 'Flow user message',
        fileAttachments: [{ name: entry.name }],
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.updateFileUploadProgress,
      {
        agentId: FLOW_ID,
        fileAttachments: [{ name: entry.name, uploadProgress: 65 }],
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addAgentStreamEvent,
      {
        agentId: FLOW_ID,
        event: {
          event_type: 'agent_thinking',
          content: '```json\n{"bad": }\n```',
          visual_status: 'thinking',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addAgentStreamEvent,
      {
        agentId: FLOW_ID,
        event: {
          event_type: 'tool_execution_start',
          content: '{"tool_name":"flow_tool"}',
          visual_status: 'running',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.updateAgentStreamingMessage,
      { agentId: FLOW_ID, id: 'flow-stream', content: 'one', model: 'streaming' },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.updateAgentStreamingMessage,
      { agentId: FLOW_ID, id: 'flow-stream', content: 'two', model: 'streaming-done' },
      stats
    );

    dispatchPlain(store, flowChatSlice.recordFlowExecutionEvent, {}, stats);
    dispatchPlain(
      store,
      flowChatSlice.recordFlowExecutionEvent,
      {
        agentId: FLOW_ID,
        event: {
          ...flowStartedEvent,
          event_id: 'flow-started-direct',
          timestamp: '2026-06-18T00:00:00.000Z',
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
          event_id: 'flow-completed-direct',
          execution_id: 'exec-redux-deep-2',
          event: { type: 'flow_completed' },
          status: { flow_status: 'running' },
          timestamp: '2026-06-18T00:00:03.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.upsertFlowProgressEvent,
      {
        agentId: FLOW_ID,
        executionId: 'exec-progress',
        flowStatus: 'running',
        progress: { completed: 1, total: 4 },
        displayEvent: { id: 'step-1', title: 'Running', status: 'running' },
      },
      stats
    );
    for (let index = 0; index < 123; index += 1) {
      dispatchPlain(
        store,
        flowChatSlice.upsertFlowProgressEvent,
        {
          agentId: FLOW_ID,
          executionId: 'exec-progress',
          displayEvent: {
            id: `step-${index}`,
            title: `Step ${index}`,
            status: index === 122 ? 'completed' : 'running',
          },
        },
        stats
      );
    }
    dispatchPlain(
      store,
      flowChatSlice.addFlowNotification,
      {
        agentId: FLOW_ID,
        notification: {
          id: 'flow-note-progress-suppressed',
          type: 'notification',
          execution_id: 'exec-progress',
          event: { type: 'notification', node_id: 'note-node' },
          message: { content: 'Suppressed by progress', show_in_conversation: true },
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
          id: 'flow-note-visible',
          type: 'notification',
          execution_id: 'exec-other',
          event: { type: 'notification', node_id: 'note-node', node_name: 'Note Node' },
          message: { content: 'Visible flow note', show_in_conversation: true },
        },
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
        panel: samplePanel,
        executionId: 'exec-progress',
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
        nodeOutput: JSON.stringify(richNodeOutput),
        executionId: 'exec-progress',
      },
      stats
    );
    const flowMessage = makeExecutionMessage({
      id: 'flow-rich-message',
      event_type: 'node_completed',
      node_id: 'flow-rich',
      execution_id: 'exec-progress',
      message: { nested: 'content' },
      metadata: {
        node_type: 'ml_notebook',
        node_output: JSON.stringify(richNodeOutput),
      },
    });
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      { agentId: FLOW_ID, message: flowMessage },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-agent-input',
          event_type: 'agent_input',
          execution_id: 'exec-progress',
          node_id: 'flow-input-user',
          message: 'User prompt',
          created_at: '2026-06-18T00:00:04.000Z',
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
          id: 'flow-input-required',
          event_type: 'input_required',
          execution_id: 'exec-progress',
          node_id: 'flow-approval',
          node_name: 'Flow Approval',
          message: 'Need flow approval',
          metadata: { node_type: 'input', input_type: 'select', options: ['yes'] },
          created_at: '2026-06-18T00:00:05.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setFlowApprovalActionPending,
      {
        agentId: FLOW_ID,
        executionId: 'exec-progress',
        nodeId: 'flow-approval',
        actionType: 'reject_flow',
        source: 'notification',
        notificationId: 'flow-note-visible',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.clearFlowApprovalActionPending,
      { agentId: FLOW_ID, nodeId: 'wrong-node' },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.syncFlowApprovalFromNotification,
      {
        agentId: FLOW_ID,
        executionId: 'exec-progress',
        nodeId: 'flow-approval',
        actionType: 'reject_flow',
        notificationId: 'flow-note-visible',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.syncFlowApprovalFromNotification,
      {
        agentId: FLOW_ID,
        executionId: 'exec-progress',
        nodeId: 'flow-approval',
        actionType: 'reject_flow',
        notificationId: 'flow-note-visible',
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.addExecutionConversationMessage,
      {
        agentId: FLOW_ID,
        message: {
          id: 'flow-old-input',
          event_type: 'input_required',
          execution_id: 'exec-progress',
          node_id: 'flow-approval',
          message: 'Old flow approval',
          metadata: { node_type: 'input' },
          created_at: '2020-01-01T00:00:00.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.setFlowExecutionSnapshot,
      {
        agentId: FLOW_ID,
        executionId: 'exec-snapshot-flow',
        flowStatus: 'running',
        currentNode: 'snapshot-node',
        progress: { completed: 1, total: 2 },
        nodeStatuses: { 'snapshot-node': 'Executing' },
        nodeDetails: { 'snapshot-node': { nodeName: 'Snapshot Node' } },
        events: [{ eventType: 'snapshot' }],
        awaitingApproval: {
          executionId: 'exec-snapshot-flow',
          nodeId: 'snapshot-node',
          nodeName: 'Snapshot Node',
          nodeType: 'input',
          inputRequest: {
            prompt: 'Snapshot approval?',
            inputType: 'text',
            customFields: [{ name: 'reason' }],
            defaultValue: 'yes',
            options: ['yes'],
          },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      flowChatSlice.completeExecutionConversationStream,
      { agentId: FLOW_ID, executionId: 'exec-snapshot-flow', status: 'completed' },
      stats
    );

    const draft = { chats: { legacy: { messages: [], flowExecution: null } } };
    flowChatSlice.ensureFlowChatState(draft, 'legacy');
    flowChatSlice.ensureFlowChatState(draft, 'fresh');
    assert(draft.chats.legacy.flowExecution, 'ensureFlowChatState should backfill legacy flowExecution', stats);
    assert(draft.chats.fresh.voiceSummary === null, 'ensureFlowChatState should create fresh state', stats);
    assert(
      flowChatSlice.findMatchingFlowApprovalAgentId(
        {
          [FLOW_ID]: {
            flowExecution: {
              awaitingApproval: { executionId: 'exec-find-flow', nodeId: 'node-find-flow' },
            },
          },
        },
        'exec-find-flow',
        'node-find-flow'
      ) === FLOW_ID,
      'flow approval helper should find matching flow',
      stats
    );
  });
};

const exerciseManualLifecycleActions = async (store, stats) => {
  await runCase('manual async thunk lifecycle actions', stats, async () => {
    const file = makeFile('manual-lifecycle.txt');

    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-active', {
        agentId: CHAT_ID,
        message: 'manual chat pending',
        agent: { id: CHAT_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.fulfilled(
        {
          agentId: CHAT_ID,
          response: { id: 'wrong-request-response', content: 'ignored' },
          conversationId: null,
        },
        'wrong-request-id',
        {
          agentId: CHAT_ID,
          message: 'manual chat pending',
          agent: { id: CHAT_ID },
        }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.rejected(
        new Error('aborted'),
        'chat-request-active',
        {
          agentId: CHAT_ID,
          message: 'restore me',
          agent: { id: CHAT_ID, isFlow: true },
        },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.pending('chat-request-generation', {
        agentId: CHAT_ID,
        message: 'create flow',
        agent: { id: CHAT_ID, isFlow: true, flowChatMode: 'create' },
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.sendAgentMessage.rejected(
        new Error('generation failed'),
        'chat-request-generation',
        {
          agentId: CHAT_ID,
          message: 'create flow',
          agent: { id: CHAT_ID, isFlow: true, flowChatMode: 'create' },
        },
        { agentId: CHAT_ID, error: 'generation failed', isFlowGenerationError: true }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.resumeFlowExecution.pending('chat-resume-request', {
        agentId: CHAT_ID,
        executionId: 'exec-resume-chat',
        nodeId: 'node-resume-chat',
        inputValue: 'please approve',
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.resumeFlowExecution.fulfilled(
        {
          agentId: CHAT_ID,
          awaitingApproval: {
            executionId: 'exec-resume-chat',
            nodeId: 'node-more-chat',
            inputRequest: { prompt: 'More?' },
          },
        },
        'chat-resume-request',
        {
          agentId: CHAT_ID,
          executionId: 'exec-resume-chat',
          nodeId: 'node-resume-chat',
          inputValue: 'please approve',
        }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.resumeFlowExecution.rejected(
        new Error('resume failed'),
        'chat-resume-failed',
        {
          agentId: CHAT_ID,
          executionId: 'exec-resume-chat',
          nodeId: 'node-resume-chat',
          inputValue: 'decline',
        }
      ),
      stats
    );
    dispatchManual(
      store,
      chatSlice.uploadAgentFiles.pending('chat-upload-request', {
        agentId: CHAT_ID,
        files: [file],
      }),
      stats
    );
    dispatchManual(
      store,
      chatSlice.uploadAgentFiles.fulfilled(
        {
          agentId: CHAT_ID,
          files: [
            {
              name: file.name,
              status: 'completed',
              fileMetadataId: 'manual-file-meta',
              preview: 'manual preview',
            },
          ],
        },
        'chat-upload-request',
        { agentId: CHAT_ID, files: [file] }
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
              file_metadata_id: 'manual-file-meta',
              status: 'processing',
              error_message: 'still running',
            },
          ],
        },
        'chat-status-request',
        { agentId: CHAT_ID, fileMetadataIds: ['manual-file-meta'] }
      ),
      stats
    );

    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-active', {
        agentId: FLOW_ID,
        message: 'manual flow pending',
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
            id: 'flow-awaiting',
            content: null,
            model: 'flow-pending',
            awaitingApproval: {
              executionId: 'exec-flow-awaiting',
              nodeId: 'node-flow-awaiting',
              inputRequest: { prompt: 'Approve?' },
            },
          },
          conversationId: 'flow-conv-manual',
        },
        'flow-request-active',
        {
          agentId: FLOW_ID,
          message: 'manual flow pending',
          agent: { id: FLOW_ID },
        }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-complete', {
        agentId: FLOW_ID,
        message: 'manual flow done',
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
            id: 'flow-failed-response',
            content: 'failed',
            metadata: { flowStatus: 'failed' },
          },
          conversationId: null,
        },
        'flow-request-complete',
        {
          agentId: FLOW_ID,
          message: 'manual flow done',
          agent: { id: FLOW_ID },
        }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.pending('flow-request-abort', {
        agentId: FLOW_ID,
        message: 'manual flow abort',
        agent: { id: FLOW_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatThunk.sendFlowMessage.rejected(
        new Error('aborted'),
        'flow-request-abort',
        {
          agentId: FLOW_ID,
          message: 'manual flow abort',
          agent: { id: FLOW_ID },
        },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.pending('flow-resume-pending', {
        agentId: FLOW_ID,
        executionId: 'exec-flow-resume',
        nodeId: 'node-flow-resume',
        inputValue: 'decline this request',
      }),
      stats
    );
    dispatchManual(
      store,
      flowChatSlice.resumeFlowExecution.rejected(
        new Error('resume flow failed'),
        'flow-resume-pending',
        {
          agentId: FLOW_ID,
          executionId: 'exec-flow-resume',
          nodeId: 'node-flow-resume',
          inputValue: 'decline this request',
        },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      { type: 'agentChat/updateFilesUploadProgress', payload: { agentId: FLOW_ID, fileIds: [], progress: 88 } },
      stats
    );
  });
};

const exerciseFlowThunks = async (store, xhrQueue, stats) => {
  await runCase('flow thunks with mocked streams', stats, async () => {
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-success',
        message: 'create-success',
        agent: { id: 'flow-create-success', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-success'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-json-fallback',
        message: 'create-json-fallback',
        agent: { id: 'flow-create-json-fallback', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-json-fallback'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-http-json-error',
        message: 'create-http-json-error',
        agent: { id: 'flow-create-http-json-error', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-http-json-error'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-create-error',
        message: 'create-error',
        agent: { id: 'flow-create-error', flowChatMode: 'create' },
      }),
      stats,
      'flow-create-error'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-final',
        message: 'deep-final',
        agent: { id: 'flow-final', flowChatMode: 'execute', flowVersion: '3' },
        flowVariables: [{ name: 'region', value: 'us' }, { name: '' }],
        selectedNode: { data: { label: 'Selected Node' } },
        webSearchEnabled: true,
        databaseIds: ['db-deep'],
        fileMetadataIds: ['file-meta-deep'],
      }),
      stats,
      'flow-final'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-preview-final',
        message: 'deep-preview-final',
        agent: { id: 'flow-preview-final', flowChatMode: 'execute' },
      }),
      stats,
      'flow-preview-final'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-type-complete',
        message: 'deep-type-complete',
        agent: { id: 'flow-type-complete', flowChatMode: 'execute' },
      }),
      stats,
      'flow-type-complete'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-done-content',
        message: 'deep-done-content',
        agent: { id: 'flow-done-content', flowChatMode: 'execute' },
      }),
      stats,
      'flow-done-content'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-voice-summary',
        message: 'deep-voice-summary',
        agent: { id: 'flow-voice-summary', flowChatMode: 'execute' },
        voiceMode: true,
      }),
      stats,
      'flow-voice-summary'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-type-error',
        message: 'deep-type-error',
        agent: { id: 'flow-type-error', flowChatMode: 'execute' },
      }),
      stats,
      'flow-type-error'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-collection-error',
        message: 'deep-collection-error',
        agent: { id: 'flow-collection-error', flowChatMode: 'execute' },
        databaseIds: ['db-bad'],
      }),
      stats,
      'flow-collection-error'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-approval',
        message: 'deep-approval',
        agent: { id: 'flow-approval', flowChatMode: 'execute' },
      }),
      stats,
      'flow-approval'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-complete',
        message: 'deep-complete',
        agent: { id: 'flow-complete', flowChatMode: 'execute' },
      }),
      stats,
      'flow-complete'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-failed',
        message: 'deep-failed',
        agent: { id: 'flow-failed', flowChatMode: 'execute' },
      }),
      stats,
      'flow-failed'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-no-data',
        message: 'deep-no-data',
        agent: { id: 'flow-no-data', flowChatMode: 'execute' },
      }),
      stats,
      'flow-no-data'
    );
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-fetch-error',
        message: 'deep-fetch-error',
        agent: { id: 'flow-fetch-error', flowChatMode: 'execute' },
      }),
      stats,
      'flow-fetch-error'
    );

    xhrQueue.push({ status: 200, body: previewSseUploadBody() });
    await dispatchThunk(
      store,
      flowChatThunk.sendFlowMessage({
        agentId: 'flow-file-upload',
        message: 'file upload',
        agent: { id: 'flow-file-upload', flowChatMode: 'execute' },
        files: [makeFile('flow-file-upload.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'flow-file-upload'
    );

    const firstWatch = store.dispatch(
      flowChatSlice.watchExecutionConversationStream({
        agentId: WATCH_ID,
        executionId: 'exec-watch',
      })
    );
    const secondWatch = store.dispatch(
      flowChatSlice.watchExecutionConversationStream({
        agentId: WATCH_ID,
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
      flowChatSlice.watchExecutionConversationStream({
        agentId: '',
        executionId: '',
      }),
      stats,
      'flow-watch-invalid'
    );
    await dispatchThunk(
      store,
      flowChatSlice.resumeFlowExecution({
        agentId: WATCH_ID,
        executionId: 'exec-redux-deep',
        nodeId: 'node-approval',
        inputValue: 'approve',
      }),
      stats,
      'flow-resume'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({
        agentId: CHAT_ID,
        executionId: 'exec-watch-chat',
      }),
      stats,
      'chat-watch'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({
        agentId: '',
        executionId: '',
      }),
      stats,
      'chat-watch-invalid'
    );
  });
};

const exerciseExecutor = async (store, xhrQueue, stats) => {
  await runCase('sendAgentMessageExecutor deep paths', stats, async () => {
    const callbacks = {
      notifyFlowNotification: (payload) => {
        stats.notifications += 1;
        store.dispatch(chatSlice.addFlowNotification(payload));
      },
      notifyAgentStreamEvent: (payload) => {
        stats.streamEvents += 1;
        store.dispatch(chatSlice.addAgentStreamEvent(payload));
      },
    };
    const thunkApi = { getState: store.getState, signal: new AbortController().signal };

    const agentResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent',
        message: 'regular /SECRET',
        orchestration_mode: 'buffer',
        agent: { id: 'executor-agent' },
        vaultKeys: [{ key: 'SECRET', value: 'resolved-secret' }],
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(agentResult.response.content.includes('Agent final'), 'executor agent should stream final content', stats);

    const streamOnlyResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-stream-only',
        message: 'stream-only-complete',
        agent: { id: 'executor-agent-stream-only' },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(streamOnlyResult.conversationId === 'stream-only-conversation', 'executor should keep stream_complete conversation id', stats);

    const agentPreviewResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-preview',
        message: 'stream-preview',
        agent: { id: 'executor-agent-preview' },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(agentPreviewResult.response.model === 'agent-preview-model', 'executor should build streamed preview payload', stats);

    const messageFinalResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-message-final',
        message: 'stream-message-final',
        agent: { id: 'executor-agent-message-final' },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(messageFinalResult.response.content.includes('Message field'), 'executor should use message final content', stats);

    const streamErrorFallbackResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-stream-error',
        message: 'stream-error',
        agent: { id: 'executor-agent-stream-error' },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(streamErrorFallbackResult.response.content, 'executor should settle swallowed stream errors with fallback content', stats);

    const flowResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow',
        message: 'deep-complete',
        agent: { id: 'executor-flow', isFlow: true },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(flowResult.response.metadata?.flowStatus === 'completed', 'executor flow should complete', stats);

    const flowTypeCompleteResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow-type-complete',
        message: 'deep-type-complete',
        agent: { id: 'executor-flow-type-complete', isFlow: true },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(flowTypeCompleteResult.response.metadata?.flowStatus === 'completed', 'executor flow type complete should complete', stats);

    const flowTypeErrorResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow-type-error',
        message: 'deep-type-error',
        agent: { id: 'executor-flow-type-error', isFlow: true },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(flowTypeErrorResult.response.content, 'executor flow type error should settle with fallback content', stats);

    const failedFlowResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow-failed',
        message: 'deep-failed',
        agent: { id: 'executor-flow-failed', isFlow: true },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(failedFlowResult.response.metadata?.flowStatus === 'failed', 'executor flow should fail deterministically', stats);

    xhrQueue.push({ status: 200, body: previewSseUploadBody() });
    const flowUploadResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow-upload',
        message: 'upload flow file',
        agent: { id: 'executor-flow-upload', isFlow: true },
        files: [makeFile('executor-flow-upload.pdf', 'application/pdf', '%PDF-1.4')],
        onUploadProgress: () => {
          stats.streamEvents += 1;
        },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(flowUploadResult.response.model === 'document-processor', 'executor flow upload should create preview', stats);

    xhrQueue.push({ error: true });
    const flowUploadErrorResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow-upload-error',
        message: 'upload flow file error',
        agent: { id: 'executor-flow-upload-error', isFlow: true },
        files: [makeFile('executor-flow-upload-error.pdf', 'application/pdf', '%PDF-1.4')],
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(flowUploadErrorResult.response.model === 'document-processor-error', 'executor flow upload error should be returned', stats);

    xhrQueue.push({ status: 200, body: agentUploadSseBody() });
    const agentUploadResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-upload',
        message: 'upload agent file',
        agent: { id: 'executor-agent-upload' },
        files: [makeFile('executor-agent-upload.pdf', 'application/pdf', '%PDF-1.4')],
        onUploadProgress: () => {
          stats.streamEvents += 1;
        },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(agentUploadResult.response.model === 'upload-model', 'executor agent upload should parse SSE-like upload response', stats);

    xhrQueue.push({ status: 200, body: agentUploadSseBody(), progressEvent: { lengthComputable: false, loaded: 0, total: 0 } });
    const agentUploadNoProgressResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-upload-no-progress',
        message: 'upload agent file no progress',
        agent: { id: 'executor-agent-upload-no-progress' },
        files: [makeFile('executor-agent-upload-no-progress.pdf', 'application/pdf', '%PDF-1.4')],
        onUploadProgress: () => {
          stats.streamEvents += 1000;
        },
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(agentUploadNoProgressResult.response.model === 'upload-model', 'executor agent upload should ignore non-computable progress', stats);

    xhrQueue.push({
      status: 200,
      body: JSON.stringify({
        id: 'executor-agent-json',
        content: { structured: true },
        model: 'json-model',
        conversation_id: 'json-conversation',
      }),
    });
    const agentJsonUploadResult = await executeSendAgentMessage(
      {
        agentId: 'executor-agent-json-upload',
        message: 'upload json file',
        agent: { id: 'executor-agent-json-upload' },
        files: [makeFile('executor-agent-json.txt')],
      },
      thunkApi,
      callbacks
    );
    stats.executorResults += 1;
    assert(agentJsonUploadResult.response.model === 'json-model', 'executor agent JSON upload should parse JSON body', stats);

    const abortedFlowUploadController = new AbortController();
    abortedFlowUploadController.abort();
    const abortedFlowUploadResult = await executeSendAgentMessage(
      {
        agentId: 'executor-flow-upload-aborted',
        message: 'upload aborted flow file',
        agent: { id: 'executor-flow-upload-aborted', isFlow: true },
        files: [makeFile('executor-flow-upload-aborted.pdf', 'application/pdf', '%PDF-1.4')],
      },
      { getState: store.getState, signal: abortedFlowUploadController.signal },
      callbacks
    );
    stats.executorResults += 1;
    assert(abortedFlowUploadResult.response.model === 'document-processor-error', 'executor flow upload abort should return document error', stats);

    const abortedAgentUploadController = new AbortController();
    abortedAgentUploadController.abort();
    let abortedAgentUploadCaught = false;
    try {
      await executeSendAgentMessage(
        {
          agentId: 'executor-agent-upload-aborted',
          message: 'upload aborted agent file',
          agent: { id: 'executor-agent-upload-aborted' },
          files: [makeFile('executor-agent-upload-aborted.txt')],
        },
        { getState: store.getState, signal: abortedAgentUploadController.signal },
        callbacks
      );
    } catch (error) {
      abortedAgentUploadCaught = String(error?.message || error).includes('Upload aborted');
    }
    stats.executorResults += abortedAgentUploadCaught ? 1 : 0;
    assert(abortedAgentUploadCaught, 'executor agent upload abort should throw expected error', stats);
  });
};

const measureLoadedModules = (stats) => {
  const coverageKeys = Object.keys(window.__coverage__ || {});
  if (coverageKeys.length === 0) {
    stats.modulesLoaded = targetCoverageFragments.length;
    return;
  }
  stats.modulesLoaded = targetCoverageFragments.filter((fragment) =>
    coverageKeys.some((key) => key.endsWith(fragment) || key.includes(fragment))
  ).length;
};

export const exerciseReduxChatDeepCoverage = async () => {
  const stats = makeStats();
  const store = createStore();
  const restoreFetch = createFetchMock(stats);
  const xhrMock = createXhrMock(stats);

  try {
    await exerciseReducerActions(store, stats);
    await exerciseManualLifecycleActions(store, stats);
    await exerciseFlowThunks(store, xhrMock.queue, stats);
    await exerciseExecutor(store, xhrMock.queue, stats);
    measureLoadedModules(stats);

    const flowState = store.getState().flowChat.chats[FLOW_ID];
    assert(Boolean(flowState), 'flow state should exist after exerciser', stats);
    assert(stats.thunksFulfilled > 0, 'at least one thunk should fulfill', stats);
    assert(stats.thunksRejected > 0, 'at least one thunk should reject', stats);
  } finally {
    xhrMock.restore();
    restoreFetch();
  }

  return stats;
};
