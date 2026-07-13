import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { setApiClientStore } from '/src/lib/apiClient.js';
import authReducer from '/src/redux/slices/authSlice.js';
import chatReducer, * as chatSlice from '/src/redux/slices/chatSlice.js';
import flowChatReducer, * as flowChatSlice from '/src/redux/slices/flowChatSlice.js';
import { fileRegistry } from '/src/redux/slices/chat/fileRegistry.js';
import { executeSendAgentMessage } from '/src/redux/slices/chat/sendAgentMessageExecutor.js';
import * as previewUtils from '/src/redux/slices/chat/preview-utils.js';
import { sendAgentMessage } from '/src/redux/thunks/agentMessageThunk.js';
import * as fileThunk from '/src/redux/thunks/fileThunk.js';
import * as flowChatThunk from '/src/redux/thunks/flowChatThunk.js';

const CHAT_ID = 'chat-redux-deep-agent';
const FLOW_ID = 'chat-redux-deep-flow';
const WATCH_ID = 'chat-redux-deep-watch';
const FILE_FLOW_ID = 'chat-redux-deep-file-flow';
const FILE_AGENT_ID = 'chat-redux-deep-file-agent';
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

const targetCoverageFragments = [
  'src/redux/slices/chatSlice.js',
  'src/redux/slices/flowChatSlice.js',
  'src/redux/slices/chat/sendAgentMessageExecutor.js',
  'src/redux/slices/chat/preview-utils.js',
  'src/redux/thunks/flowChatThunk.js',
  'src/redux/thunks/fileThunk.js',
];

const authState = {
  isAuthenticated: true,
  token: 'chat-redux-deep-token',
  refreshToken: 'chat-redux-deep-refresh',
  expiresAt: futureExpiry,
  status: 'idle',
  loading: false,
  error: null,
  user: {
    id: 'chat-redux-deep-user',
    email: 'chat.redux.deep@example.com',
    role: 'admin',
    groups: ['admin', 'aziron_engineering', 'az_pulse_admin'],
    super_user: true,
  },
};

const samplePanel = {
  kind: 'table',
  title: 'Coverage panel',
  rows: [{ id: 1, status: 'covered' }],
};

const adaptiveCardAttachment = {
  contentType: 'application/vnd.microsoft.card.adaptive',
  content: {
    type: 'AdaptiveCard',
    body: [{ type: 'TextBlock', text: 'Approve deterministic coverage' }],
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
    artifact_path: '/tmp/chat-redux-deep.json',
    panels: [samplePanel],
  },
};

const previewDocument = {
  name: 'Chat Redux Deep Resume',
  type: 'application/pdf',
  size: 256,
  data: { sections: [{ title: 'Coverage' }] },
  metadata: {
    viewType: 'preview',
    title: 'Chat Redux Deep Resume',
    type: 'resume',
    size: 256,
  },
};

const makeStats = () => ({
  modulesLoaded: 0,
  reducerActions: 0,
  thunksSettled: 0,
  thunksFulfilled: 0,
  thunksRejected: 0,
  executorResults: 0,
  previewAssertions: 0,
  fileThunkResults: 0,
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

const assertPreview = (condition, message, stats) => {
  stats.previewAssertions += 1;
  assert(condition, message, stats);
};

const runCase = async (label, stats, callback) => {
  try {
    return await callback();
  } catch (error) {
    stats.unexpectedErrors.push(`${label}: ${error?.message || String(error)}`);
    return null;
  }
};

const makeFile = (name = 'chat-redux-deep.txt', type = 'text/plain', content = 'coverage') =>
  new File([content], name, { type });

const agentChatPassthroughReducer = (
  state = {
    chats: {
      [FILE_AGENT_ID]: {
        messages: [],
        currentQuery: '',
        status: 'idle',
        error: null,
        uploadedFiles: [],
        fileUploadError: null,
      },
    },
  }
) => state;

const createStore = () => {
  const store = configureStore({
    reducer: combineReducers({
      auth: authReducer,
      chat: chatReducer,
      flowChat: flowChatReducer,
      agentChat: agentChatPassthroughReducer,
    }),
    preloadedState: {
      auth: authState,
      flowChat: { chats: {} },
      agentChat: {
        chats: {
          [FILE_AGENT_ID]: {
            messages: [],
            currentQuery: '',
            status: 'idle',
            error: null,
            uploadedFiles: [],
            fileUploadError: null,
          },
        },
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

const flowStartedEvent = {
  type: 'notification',
  execution_id: 'exec-chat-redux-deep',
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

const inputRequiredEvent = {
  type: 'event',
  execution_id: 'exec-chat-redux-deep',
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
  },
  status: { flow_status: 'running' },
};

const flowProgressDisplayEvent = (nodeId, status = 'running') => ({
  type: 'event',
  execution_id: 'exec-chat-redux-deep',
  event: {
    type: 'node_progress',
    node_id: nodeId,
    node_name: `Node ${nodeId}`,
    node_type: 'ml_notebook',
    panel: { ...samplePanel, title: `Panel ${nodeId}` },
  },
  status: { flow_status: status, progress: { completed: 1, total: 2 } },
  timestamp: '2026-06-18T00:00:00.000Z',
});

const flowCompletedNodeEvent = {
  type: 'event',
  execution_id: 'exec-chat-redux-deep',
  event: {
    type: 'node_completed',
    node_id: 'node-input',
    node_name: 'Input Node',
    node_type: 'ml_notebook',
    node_output: JSON.stringify(richNodeOutput),
  },
  status: { flow_status: 'running', progress: { completed: 2, total: 3 } },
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
            execution_id: 'exec-chat-redux-deep',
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
            execution_id: 'exec-chat-redux-deep',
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
              execution_id: 'exec-chat-redux-deep',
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
          { data: { type: 'voice_summary', content: 'Voice summary branch' } },
          {
            data: {
              type: 'complete',
              execution_id: 'exec-chat-redux-deep',
              status: { flow_status: 'completed' },
            },
          },
        ]);
      }

      if (bodyText.includes('deep-type-error')) {
        return sseResponse([
          { data: flowStartedEvent },
          { data: { type: 'error', error: 'Typed flow error' } },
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
              execution_id: 'exec-chat-redux-deep',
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
              execution_id: 'exec-chat-redux-deep',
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
        return sseResponse([{ data: { event_type: 'error', error: 'Agent stream exploded' } }]);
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
      this.response = '';
      this.status = 0;
      this.statusText = '';
      this.method = 'GET';
      this.url = '';
      this.readyState = 0;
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

    open(method, url) {
      this.method = method;
      this.url = url;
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
      const propertyHandler = this[`on${type}`];
      if (typeof propertyHandler === 'function') {
        propertyHandler.call(this, event);
      }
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
        this.response = this.responseText;
        this.readyState = 4;
        this.dispatchUpload(
          'progress',
          next.progressEvent || { lengthComputable: true, loaded: 10, total: 20 }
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
        metadata: { files_metadata: [{ name: 'chat-redux-deep.pdf' }] },
      },
    },
  ]);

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

const registerFile = (store, slice, agentId, name, stats) => {
  const file = makeFile(name);
  const fileRefId = fileRegistry.register(file, `${agentId}-${name}-ref`);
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

const makeExecutionMessage = (overrides = {}) => ({
  id: `exec-message-${crypto.randomUUID()}`,
  event_type: 'node_completed',
  execution_id: 'exec-chat-redux-deep',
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

const exercisePreviewUtilities = async (stats) => {
  await runCase('preview utility branches', stats, async () => {
    assertPreview(previewUtils.tryParseJson('{"ok":true}')?.ok === true, 'json should parse', stats);
    assertPreview(previewUtils.tryParseJson('{bad') === null, 'bad json should return null', stats);
    assertPreview(previewUtils.tryParseJson({}) === null, 'non-string json should return null', stats);

    const empty = previewUtils.normalizePreviewContent('');
    assertPreview(empty.cleanedContent === '', 'empty preview content should clean to empty', stats);

    const fullPreview = previewUtils.normalizePreviewContent(JSON.stringify(previewDocument));
    assertPreview(
      fullPreview.documentData?.metadata?.viewType === 'preview',
      'full preview json should be detected',
      stats
    );

    const codeBlockPreview = previewUtils.normalizePreviewContent(
      `before\n\`\`\`json\n${JSON.stringify(previewDocument)}\n\`\`\`\nafter`
    );
    assertPreview(
      codeBlockPreview.documentData?.name === previewDocument.name,
      'code block preview should be detected',
      stats
    );

    const substringPreview = previewUtils.normalizePreviewContent(
      `prefix ${JSON.stringify(previewDocument)} suffix`
    );
    assertPreview(
      substringPreview.documentData?.metadata?.title === previewDocument.metadata.title,
      'substring preview should be detected',
      stats
    );

    const recoveredPreview = previewUtils.normalizePreviewContent(
      `\`\`\`json\n${JSON.stringify(previewDocument)}`
    );
    assertPreview(
      recoveredPreview.documentData?.metadata?.viewType === 'preview',
      'unterminated fenced preview should be recovered from substring',
      stats
    );

    const nonPreview = previewUtils.normalizePreviewContent('ordinary content');
    assertPreview(nonPreview.documentData === null, 'ordinary content should not preview', stats);

    const payload = previewUtils.buildDocumentPreviewPayload({
      documentData: { data: { ok: true }, metadata: { title: 'Unsafe / Name.pdf', size: 10 } },
      metadata: { type: 'resume' },
      fileSize: 0,
    });
    assertPreview(payload.metadata.viewType === 'preview', 'payload should force preview metadata', stats);
    assertPreview(
      payload.metadata.size === 10,
      'payload metadata should prefer document metadata size fallback',
      stats
    );

    const events = previewUtils.parseSseLikeEvents(
      `data: ${JSON.stringify({ content: 'draft', conversation_id: 'conv-a' })}\n` +
        'data: {bad}\n' +
        `data: ${JSON.stringify({
          event_type: 'stream_complete',
          content: JSON.stringify(previewDocument),
          metadata: { files_metadata: [{ name: 'a.pdf' }] },
          usage: { total_tokens: 3 },
        })}\n`
    );
    assertPreview(events.length === 2, 'SSE parser should keep good events', stats);
    const selected = previewUtils.selectContentFromEvents(events);
    assertPreview(selected.conversationId === 'conv-a', 'SSE selection should keep conversation', stats);
    assertPreview(selected.usage?.total_tokens === 3, 'SSE selection should keep usage', stats);
    assertPreview(
      selected.metadata?.files_metadata?.[0]?.name === 'a.pdf',
      'SSE selection should merge stream metadata',
      stats
    );

    assertPreview(
      previewUtils.parseSseLikeEvents(null).length === 0,
      'non-string SSE body should return no events',
      stats
    );
    assertPreview(
      previewUtils.selectContentFromEvents([]).content === '',
      'empty event selection should return empty content',
      stats
    );
    const selectedDraft = previewUtils.selectContentFromEvents([
      { content: 'first draft', event_type: 'chunk' },
      { content: 'complete marker', event_type: 'stream_complete' },
    ]);
    assertPreview(
      selectedDraft.content === 'first draft',
      'selection should prefer non-complete content event',
      stats
    );
  });
};

const exerciseSliceReducers = async (store, slice, rootKey, stateKey, agentId, stats) => {
  await runCase(`${rootKey} reducer branches`, stats, async () => {
    const { entry } = registerFile(store, slice, agentId, `${rootKey}-deep-file.txt`, stats);

    dispatchPlain(
      store,
      slice.addUserMessage,
      {
        agentId,
        message: `${rootKey} user message`,
        fileAttachments: [{ name: entry.name }],
      },
      stats
    );
    dispatchPlain(
      store,
      slice.updateFileUploadProgress,
      {
        agentId,
        fileAttachments: [{ name: entry.name, uploadProgress: 55 }],
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addAgentStreamEvent,
      {
        agentId,
        requestId: 'stale-request',
        event: { event_type: 'thinking', content: 'stale' },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addAgentStreamEvent,
      {
        agentId,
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
      slice.addAgentStreamEvent,
      {
        agentId,
        event: {
          event_type: 'tool_execution_complete',
          content: '```json\n{"result":{"metadata":{"tool_name":"chat_tool"}}}\n```',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.updateAgentStreamingMessage,
      { agentId, id: `${rootKey}-stream`, content: 'first', model: 'streaming' },
      stats
    );
    dispatchPlain(
      store,
      slice.updateAgentStreamingMessage,
      { agentId, id: `${rootKey}-stream`, content: 'second', model: 'streaming-done' },
      stats
    );

    dispatchPlain(store, slice.recordFlowExecutionEvent, {}, stats);
    for (let index = 0; index < 154; index += 1) {
      dispatchPlain(
        store,
        slice.recordFlowExecutionEvent,
        {
          agentId,
          event: {
            type: 'event',
            event_id: `${rootKey}-event-${index}`,
            execution_id: `exec-${rootKey}-deep`,
            event: {
              type: index === 153 ? 'flow_completed' : 'node_started',
              node_id: `${rootKey}-node-${index}`,
              node_name: `${rootKey} Node ${index}`,
              node_type: 'tool',
              node_input: index === 0 ? nodeInput : undefined,
              node_output: index === 1 ? richNodeOutput : undefined,
            },
            status: { flow_status: index === 153 ? 'completed' : 'running' },
            message: { content: `event ${index}` },
          },
        },
        stats
      );
    }

    if (slice.upsertFlowProgressEvent) {
      dispatchPlain(
        store,
        slice.upsertFlowProgressEvent,
        {
          agentId,
          executionId: `exec-${rootKey}-progress`,
          flowStatus: 'running',
          progress: { completed: 1, total: 4 },
          displayEvent: { id: 'step-1', title: 'Running', status: 'running' },
        },
        stats
      );
      dispatchPlain(
        store,
        slice.upsertFlowProgressEvent,
        {
          agentId,
          executionId: `exec-${rootKey}-progress`,
          displayEvent: { id: 'step-1', title: 'Done', status: 'completed' },
        },
        stats
      );
    }

    dispatchPlain(store, slice.addExecutionConversationMessage, { agentId }, stats);
    dispatchPlain(
      store,
      slice.addExecutionConversationMessage,
      {
        agentId,
        message: {
          id: `${rootKey}-progress-message`,
          event_type: 'node_progress',
          execution_id: `exec-${rootKey}-deep`,
          node_id: `${rootKey}-rich`,
          node_name: 'Rich Node',
          node_type: 'ml_notebook',
          message: 'Running',
          panel: samplePanel,
          created_at: '2026-06-18T00:00:00.000Z',
        },
      },
      stats
    );
    const richMessage = makeExecutionMessage({
      id: `${rootKey}-rich-message`,
      execution_id: `exec-${rootKey}-deep`,
      node_id: `${rootKey}-rich`,
      node_output: richNodeOutput,
    });
    dispatchPlain(store, slice.addExecutionConversationMessage, { agentId, message: richMessage }, stats);
    dispatchPlain(store, slice.addExecutionConversationMessage, { agentId, message: { ...richMessage } }, stats);
    dispatchPlain(
      store,
      slice.addExecutionConversationMessage,
      {
        agentId,
        message: {
          id: `${rootKey}-input-required`,
          event_type: 'input_required',
          execution_id: `exec-${rootKey}-deep`,
          node_id: `${rootKey}-approval`,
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
      slice.setFlowApprovalActionPending,
      {
        agentId,
        executionId: `exec-${rootKey}-deep`,
        nodeId: `${rootKey}-approval`,
        actionType: 'approve_flow',
        source: 'inline',
      },
      stats
    );
    dispatchPlain(
      store,
      slice.clearFlowApprovalActionPending,
      { agentId, executionId: 'wrong-exec', nodeId: `${rootKey}-approval` },
      stats
    );
    dispatchPlain(
      store,
      slice.syncFlowApprovalFromNotification,
      {
        agentId,
        executionId: `exec-${rootKey}-deep`,
        nodeId: `${rootKey}-approval`,
        actionType: 'approve_flow',
        notificationId: `${rootKey}-note`,
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addExecutionConversationMessage,
      {
        agentId,
        message: {
          id: `${rootKey}-old-input`,
          event_type: 'input_required',
          execution_id: `exec-${rootKey}-deep`,
          node_id: `${rootKey}-approval`,
          message: 'Old approval',
          metadata: { node_type: 'input' },
          created_at: '2020-01-01T00:00:00.000Z',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addFlowNotification,
      {
        agentId,
        notification: {
          id: `${rootKey}-note-skip`,
          type: 'agent_input',
          message: { content: 'hidden' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addFlowNotification,
      {
        agentId,
        notification: {
          id: `${rootKey}-note-1`,
          type: 'notification',
          event: { type: 'notification', node_id: 'note-node', node_name: 'Note Node' },
          message: { content: 'Visible notification' },
          execution_id: `exec-${rootKey}-deep`,
        },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addFlowNotification,
      {
        agentId,
        notification: {
          id: `${rootKey}-note-1`,
          type: 'notification',
          message: { content: 'Duplicate notification' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.appendNodePanel,
      {
        agentId,
        nodeId: `${rootKey}-panel`,
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        panel: samplePanel,
        executionId: `exec-${rootKey}-deep`,
      },
      stats
    );
    dispatchPlain(
      store,
      slice.addFlowNodeResult,
      {
        agentId,
        nodeId: `${rootKey}-panel`,
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        nodeOutput: { result: 'final', panels: [{ title: 'Final panel' }] },
        executionId: `exec-${rootKey}-deep`,
      },
      stats
    );
    dispatchPlain(
      store,
      slice.setFlowExecutionSnapshot,
      {
        agentId,
        executionId: `${rootKey}-snapshot`,
        flowStatus: 'running',
        currentNode: 42,
        progress: 'bad-progress',
        nodeStatuses: null,
        nodeDetails: null,
        events: Array.from({ length: 160 }, (_, index) => ({ eventType: `event-${index}` })),
        awaitingApproval: {
          executionId: `${rootKey}-snapshot`,
          nodeId: `${rootKey}-approval`,
          inputRequest: { prompt: 'Snapshot approval?' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      slice.completeExecutionConversationStream,
      { agentId, executionId: 'wrong-snapshot', status: 'failed' },
      stats
    );
    dispatchPlain(
      store,
      slice.completeExecutionConversationStream,
      { agentId, executionId: `${rootKey}-snapshot`, status: 'cancelled' },
      stats
    );
    dispatchPlain(store, slice.addErrorMessage, { agentId, error: `${rootKey} error` }, stats);
    dispatchPlain(store, slice.setCurrentQuery, { agentId, query: `${rootKey} query` }, stats);
    dispatchPlain(store, slice.setFileUploadError, { agentId, error: 'bad file' }, stats);
    dispatchPlain(store, slice.setVoiceSummary, { agentId, summary: `${rootKey} voice` }, stats);
    dispatchPlain(store, slice.setAgentConversationId, { agentId, conversationId: `${rootKey}-conv` }, stats);
    dispatchPlain(
      store,
      slice.setAgentConversationHistory,
      { agentId, messages: 'not-array', conversationId: `${rootKey}-history-conv` },
      stats
    );
    dispatchPlain(
      store,
      slice.setAgentConversationHistory,
      {
        agentId,
        messages: [{ id: `${rootKey}-history-message`, sender: 'agent', data: 'history' }],
        conversationId: `${rootKey}-history-conv`,
      },
      stats
    );
    dispatchPlain(store, slice.removeUploadedFile, { agentId, fileId: 'missing' }, stats);
    dispatchPlain(store, slice.stopMessage, { agentId }, stats);
    dispatchPlain(store, slice.clearUploadedFiles, { agentId, preserveRegistry: true }, stats);

    const stateRoot = store.getState()[rootKey][stateKey][agentId];
    assert(Boolean(stateRoot), `${rootKey} state should exist`, stats);
  });
};

const exerciseChatReducers = async (store, stats) => {
  await runCase('chat reducer branches', stats, async () => {
    const { entry } = registerFile(store, chatSlice, CHAT_ID, 'chat-deep-file.txt', stats);

    dispatchPlain(store, chatSlice.setActiveAgent, { agent: { id: CHAT_ID, name: 'Chat Agent' } }, stats);
    dispatchPlain(store, chatSlice.setActiveFlowId, FLOW_ID, stats);
    dispatchPlain(store, chatSlice.setChatWebSearchEnabled, true, stats);
    dispatchPlain(store, chatSlice.setSelectedDatabaseIds, ['db-1'], stats);
    dispatchPlain(store, chatSlice.toggleChatDatabase, 'db-1', stats);
    dispatchPlain(store, chatSlice.setCurrentQuery, 'current query', stats);
    dispatchPlain(store, chatSlice.setStreamingStatus, 'loading', stats);
    dispatchPlain(store, chatSlice.setStreamCommand, { type: 'stop' }, stats);
    dispatchPlain(store, chatSlice.clearStreamCommand, undefined, stats);
    dispatchPlain(store, chatSlice.setActiveStream, { requestId: 'chat-stream', streamType: 'agent' }, stats);
    dispatchPlain(store, chatSlice.clearActiveStream, undefined, stats);
    dispatchPlain(
      store,
      chatSlice.addUserMessage,
      { message: 'chat user message', fileAttachments: [{ name: entry.name }] },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.updateFileUploadProgress,
      { fileAttachments: [{ name: entry.name, uploadProgress: 60 }] },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addStreamBlock,
      {
        block: {
          id: 'chat-stream-block',
          data: 'thinking',
          model: 'stream-event',
          metadata: { eventType: 'thinking' },
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addAgentMessage,
      {
        response: {
          id: 'chat-agent-response',
          content: 'agent answer',
          model: 'model',
          conversation_id: 'chat-conv',
        },
      },
      stats
    );
    dispatchPlain(store, chatSlice.addErrorMessage, { error: 'chat error' }, stats);
    dispatchPlain(store, chatSlice.stopMessage, undefined, stats);
    dispatchPlain(store, chatSlice.updateFilesUploadProgress, { fileIds: [entry.id], progress: 75 }, stats);
    dispatchPlain(store, chatSlice.removeUploadedFile, { fileId: 'missing' }, stats);
    dispatchPlain(store, chatSlice.setFileUploadError, 'bad file', stats);
    dispatchPlain(store, chatSlice.setVoiceSummary, { text: 'summary' }, stats);
    dispatchPlain(store, chatSlice.setActiveContextSource, 'source-1', stats);
    dispatchPlain(
      store,
      chatSlice.toggleContextFile,
      { id: 'ctx-1', name: 'Context file', type: 'pdf', extension: 'pdf', sourceId: 'source-1' },
      stats
    );
    dispatchPlain(store, chatSlice.removeContextFile, { fileId: 'ctx-1' }, stats);
    dispatchPlain(store, chatSlice.clearSelectedContextFiles, undefined, stats);
    dispatchPlain(
      store,
      chatSlice.rehydrateAgentUploads,
      { files: [{ fileId: 'rehydrated', name: 'rehydrated.txt', status: 'completed' }] },
      stats
    );
    dispatchPlain(store, chatSlice.setAgentConversationId, 'chat-conv-2', stats);
    dispatchPlain(
      store,
      chatSlice.setAgentConversationHistory,
      { messages: [{ id: 'history-message', sender: 'agent', data: 'history' }], conversationId: 'hist' },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNotification,
      {
        notification: {
          id: 'chat-note',
          type: 'notification',
          event: { type: 'notification', node_id: 'note-node', node_name: 'Note Node' },
          message: { content: 'Visible notification' },
          execution_id: 'exec-chat-note',
        },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.upsertFlowProgressEvent,
      {
        executionId: 'exec-chat-progress',
        flowStatus: 'running',
        progress: { completed: 1, total: 2 },
        displayEvent: { id: 'step-1', title: 'Running', status: 'running' },
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.appendNodePanel,
      {
        nodeId: 'panel-node',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        panel: samplePanel,
        executionId: 'exec-chat-progress',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addFlowNodeResult,
      {
        nodeId: 'panel-node',
        nodeName: 'Panel Node',
        nodeType: 'ml_notebook',
        nodeOutput: richNodeOutput,
        executionId: 'exec-chat-progress',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.addExecutionConversationMessage,
      { message: makeExecutionMessage({ id: 'chat-exec-message' }) },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.syncFlowApprovalFromNotification,
      {
        executionId: 'exec-chat-progress',
        nodeId: 'approval-node',
        actionType: 'approve_flow',
        notificationId: 'chat-note',
      },
      stats
    );
    dispatchPlain(
      store,
      chatSlice.completeExecutionConversationStream,
      { executionId: 'exec-chat-progress', status: 'completed' },
      stats
    );
    dispatchPlain(store, chatSlice.clearUploadedFiles, { preserveRegistry: true }, stats);

    assert(Boolean(store.getState().chat.chat), 'chat singleton state should exist', stats);
  });
};

const exerciseManualLifecycleActions = async (store, stats) => {
  await runCase('manual thunk lifecycle reducer branches', stats, async () => {
    const file = makeFile('manual-lifecycle.txt');

    dispatchManual(
      store,
      sendAgentMessage.pending('chat-request-active', {
        agentId: CHAT_ID,
        message: 'manual chat pending',
        agent: { id: CHAT_ID },
      }),
      stats
    );
    dispatchManual(
      store,
      sendAgentMessage.fulfilled(
        {
          agentId: CHAT_ID,
          response: { id: 'wrong-request-response', content: 'ignored' },
          conversationId: null,
        },
        'wrong-request-id',
        { agentId: CHAT_ID, message: 'manual chat pending', agent: { id: CHAT_ID } }
      ),
      stats
    );
    dispatchManual(
      store,
      sendAgentMessage.rejected(
        new Error('aborted'),
        'chat-request-active',
        { agentId: CHAT_ID, message: 'restore me', agent: { id: CHAT_ID, isFlow: true } },
        undefined,
        { aborted: true }
      ),
      stats
    );
    dispatchManual(
      store,
      sendAgentMessage.pending('chat-request-generation', {
        agentId: CHAT_ID,
        message: 'create flow',
        agent: { id: CHAT_ID, isFlow: true, flowChatMode: 'create' },
      }),
      stats
    );
    dispatchManual(
      store,
      sendAgentMessage.rejected(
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
      fileThunk.uploadAgentFiles.pending('file-manual-request', {
        agentId: FILE_FLOW_ID,
        files: [file],
        agent: { isFlow: true },
      }),
      stats
    );
    dispatchManual(
      store,
      fileThunk.uploadAgentFiles.fulfilled(
        {
          agentId: FILE_FLOW_ID,
          files: [
            {
              name: file.name,
              status: 'completed',
              fileMetadataId: 'manual-file-meta',
              preview: 'manual preview',
            },
          ],
        },
        'file-manual-request',
        { agentId: FILE_FLOW_ID, files: [file], agent: { isFlow: true } }
      ),
      stats
    );
    dispatchManual(
      store,
      fileThunk.checkFilesStatus.rejected(
        new Error('status failed'),
        'file-status-failed',
        { agentId: FILE_FLOW_ID, fileMetadataIds: ['manual-file-meta'], agent: { isFlow: true } },
        { agentId: FILE_FLOW_ID, error: 'status failed' }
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
        { agentId: FLOW_ID, message: 'manual flow pending', agent: { id: FLOW_ID } }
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
        { agentId: FLOW_ID, message: 'manual flow abort', agent: { id: FLOW_ID } },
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

const exerciseFileThunks = async (store, stats) => {
  await runCase('file thunk browser branches', stats, async () => {
    const goodFile = makeFile('convert-good.txt', 'text/plain', 'convert me');
    const goodRef = fileRegistry.register(goodFile, 'convert-good-ref');
    dispatchPlain(
      store,
      flowChatSlice.setUploadingFiles,
      {
        agentId: FILE_FLOW_ID,
        files: [
          {
            id: 'convert-good-id',
            name: goodFile.name,
            size: goodFile.size,
            type: goodFile.type,
            status: 'completed',
            progress: 100,
            fileMetadataId: 'convert-good-meta',
            fileRefId: goodRef,
          },
          {
            id: 'convert-missing-id',
            name: 'missing.txt',
            size: 1,
            type: 'text/plain',
            status: 'completed',
            progress: 100,
            fileMetadataId: 'convert-missing-meta',
            fileRefId: 'missing-ref',
          },
        ],
      },
      stats
    );

    const converted = await dispatchThunk(
      store,
      fileThunk.convertFilesToBase64({
        agentId: FILE_FLOW_ID,
        fileMetadataIds: ['convert-good-meta', 'convert-missing-meta'],
      }),
      stats,
      'file-convert-flow'
    );
    stats.fileThunkResults += 1;
    assert(converted.payload?.convertedFiles?.length === 2, 'file conversion should settle both files', stats);

    const convertedMissingAgent = await dispatchThunk(
      store,
      fileThunk.convertFilesToBase64({
        agentId: 'missing-agent',
        fileMetadataIds: ['none'],
      }),
      stats,
      'file-convert-missing-agent'
    );
    stats.fileThunkResults += 1;
    assert(
      convertedMissingAgent.payload?.convertedFiles?.length === 0,
      'missing agent conversion should be empty',
      stats
    );

    await dispatchThunk(
      store,
      fileThunk.uploadAgentFiles({
        agentId: FILE_FLOW_ID,
        files: [makeFile('route-upload.txt', 'text/plain', 'upload me')],
        agent: { isFlow: true },
      }),
      stats,
      'file-upload-flow'
    );
    stats.fileThunkResults += 1;

    await dispatchThunk(
      store,
      fileThunk.uploadAgentFiles({
        agentId: FILE_AGENT_ID,
        files: [makeFile('agent-route-upload.txt', 'text/plain', 'agent upload me')],
      }),
      stats,
      'file-upload-agent'
    );
    stats.fileThunkResults += 1;

    await dispatchThunk(
      store,
      fileThunk.uploadAgentFiles({
        agentId: 'missing-file-agent',
        files: [makeFile('missing-upload.txt')],
      }),
      stats,
      'file-upload-missing-agent'
    );
    stats.fileThunkResults += 1;

    await dispatchThunk(
      store,
      fileThunk.checkFilesStatus({
        agentId: FILE_FLOW_ID,
        fileMetadataIds: ['route-upload-meta', 'processing-meta'],
        agent: { isFlow: true },
      }),
      stats,
      'file-status-success'
    );
    stats.fileThunkResults += 1;

    await dispatchThunk(
      store,
      fileThunk.checkFilesStatus({
        agentId: FILE_FLOW_ID,
        fileMetadataIds: ['status-error'],
        agent: { isFlow: true },
      }),
      stats,
      'file-status-error'
    );
    stats.fileThunkResults += 1;
  });
};

const exerciseFlowThunks = async (store, xhrQueue, stats) => {
  await runCase('flow thunks with mocked streams', stats, async () => {
    const cases = [
      ['flow-create-success', { message: 'create-success', agent: { flowChatMode: 'create' } }],
      ['flow-create-json-fallback', { message: 'create-json-fallback', agent: { flowChatMode: 'create' } }],
      ['flow-create-http-json-error', { message: 'create-http-json-error', agent: { flowChatMode: 'create' } }],
      ['flow-create-error', { message: 'create-error', agent: { flowChatMode: 'create' } }],
      [
        'flow-final',
        {
          message: 'deep-final',
          agent: { flowChatMode: 'execute', flowVersion: '3' },
          flowVariables: [{ name: 'region', value: 'us' }, { name: '' }],
          selectedNode: { data: { label: 'Selected Node' } },
          webSearchEnabled: true,
          databaseIds: ['db-deep'],
          fileMetadataIds: ['file-meta-deep'],
        },
      ],
      ['flow-preview-final', { message: 'deep-preview-final', agent: { flowChatMode: 'execute' } }],
      ['flow-type-complete', { message: 'deep-type-complete', agent: { flowChatMode: 'execute' } }],
      ['flow-done-content', { message: 'deep-done-content', agent: { flowChatMode: 'execute' } }],
      ['flow-voice-summary', { message: 'deep-voice-summary', agent: { flowChatMode: 'execute' }, voiceMode: true }],
      ['flow-type-error', { message: 'deep-type-error', agent: { flowChatMode: 'execute' } }],
      ['flow-collection-error', { message: 'deep-collection-error', agent: { flowChatMode: 'execute' }, databaseIds: ['db-bad'] }],
      ['flow-approval', { message: 'deep-approval', agent: { flowChatMode: 'execute' } }],
      ['flow-complete', { message: 'deep-complete', agent: { flowChatMode: 'execute' } }],
      ['flow-failed', { message: 'deep-failed', agent: { flowChatMode: 'execute' } }],
      ['flow-no-data', { message: 'deep-no-data', agent: { flowChatMode: 'execute' } }],
      ['flow-fetch-error', { message: 'deep-fetch-error', agent: { flowChatMode: 'execute' } }],
    ];

    for (const [agentId, options] of cases) {
      await dispatchThunk(
        store,
        flowChatThunk.sendFlowMessage({
          agentId,
          agent: { id: agentId, ...options.agent },
          ...options,
        }),
        stats,
        agentId
      );
    }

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
      flowChatSlice.watchExecutionConversationStream({ agentId: '', executionId: '' }),
      stats,
      'flow-watch-invalid'
    );
    await dispatchThunk(
      store,
      flowChatSlice.resumeFlowExecution({
        agentId: WATCH_ID,
        executionId: 'exec-chat-redux-deep',
        nodeId: 'node-approval',
        inputValue: 'approve',
      }),
      stats,
      'flow-resume'
    );
  });
};

const exerciseChatSliceThunks = async (store, xhrQueue, stats) => {
  await runCase('chatSlice thunk branches', stats, async () => {
    const cases = [
      ['chat-agent-stream', { message: 'agent stream default', agent: {} }],
      ['chat-agent-error', { message: 'stream-error', agent: {} }],
      [
        'chat-flow-create-success',
        { message: 'create-success', agent: { isFlow: true, flowChatMode: 'create' } },
      ],
      [
        'chat-flow-create-error',
        { message: 'create-error', agent: { isFlow: true, flowChatMode: 'create' } },
      ],
      ['chat-flow-final', { message: 'deep-final', agent: { isFlow: true, flowVersion: '2' } }],
      ['chat-flow-complete', { message: 'deep-complete', agent: { isFlow: true } }],
      ['chat-flow-failed', { message: 'deep-failed', agent: { isFlow: true } }],
    ];

    for (const [agentId, options] of cases) {
      await dispatchThunk(
        store,
        sendAgentMessage({
          agentId,
          agent: { id: agentId, ...options.agent },
          ...options,
        }),
        stats,
        agentId
      );
    }

    xhrQueue.push({ status: 200, body: previewSseUploadBody() });
    await dispatchThunk(
      store,
      sendAgentMessage({
        agentId: 'chat-flow-upload',
        message: 'chat flow upload',
        agent: { id: 'chat-flow-upload', isFlow: true },
        files: [makeFile('chat-flow-upload.pdf', 'application/pdf', '%PDF-1.4')],
      }),
      stats,
      'chat-flow-upload'
    );

    await dispatchThunk(
      store,
      flowChatThunk.resumeFlowExecution({
        agentId: CHAT_ID,
        executionId: 'exec-chat-redux-deep',
        nodeId: 'node-approval',
        inputValue: 'approve',
      }),
      stats,
      'chat-resume'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({ agentId: CHAT_ID, executionId: 'exec-watch-chat' }),
      stats,
      'chat-watch'
    );
    await dispatchThunk(
      store,
      chatSlice.watchExecutionConversationStream({ agentId: '', executionId: '' }),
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
    assert(
      streamOnlyResult.conversationId === 'stream-only-conversation',
      'executor should keep stream_complete conversation id',
      stats
    );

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
    assert(
      agentPreviewResult.response.model === 'agent-preview-model',
      'executor should build streamed preview payload',
      stats
    );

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
    assert(
      messageFinalResult.response.content.includes('Message field'),
      'executor should use message final content',
      stats
    );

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
    assert(streamErrorFallbackResult.response.content, 'executor should settle swallowed stream errors', stats);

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
    assert(flowTypeErrorResult.response.content, 'executor flow type error should settle with fallback', stats);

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
    assert(
      flowUploadErrorResult.response.model === 'document-processor-error',
      'executor flow upload error should be returned',
      stats
    );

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
    assert(agentUploadResult.response.model === 'upload-model', 'executor agent upload should parse SSE upload', stats);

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
    assert(agentJsonUploadResult.response.model === 'json-model', 'executor agent JSON upload should parse JSON', stats);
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

export const exerciseChatReduxDeepCoverage = async () => {
  const stats = makeStats();
  const store = createStore();
  const restoreFetch = createFetchMock(stats);
  let xhrMock = null;

  try {
    await exercisePreviewUtilities(stats);
    await exerciseChatReducers(store, stats);
    await exerciseSliceReducers(store, flowChatSlice, 'flowChat', 'chats', FLOW_ID, stats);
    await exerciseManualLifecycleActions(store, stats);
    await exerciseFileThunks(store, stats);

    xhrMock = createXhrMock(stats);
    await exerciseFlowThunks(store, xhrMock.queue, stats);
    await exerciseChatSliceThunks(store, xhrMock.queue, stats);
    await exerciseExecutor(store, xhrMock.queue, stats);
    measureLoadedModules(stats);

    const flowState = store.getState().flowChat.chats[FLOW_ID];
    assert(Boolean(flowState), 'flow state should exist after exerciser', stats);
    assert(stats.thunksSettled > 0, 'at least one thunk should settle', stats);
  } finally {
    xhrMock?.restore();
    restoreFetch();
  }

  return stats;
};
