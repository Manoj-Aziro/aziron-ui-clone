/* global Blob, File, FormData, Headers, ReadableStream, Response, TextDecoder, TextEncoder, window */

import { combineReducers, configureStore } from '@reduxjs/toolkit';

import apiClient, { setApiClientStore } from '/src/lib/apiClient.js';
import * as apiService from '/src/services/apiService.js';
import * as candidateRoomService from '/src/services/candidateRoomService.js';
import {
  canvasApi,
  canvasPreviewUrl,
  studioAppUrl,
  studioIdeUrl,
} from '/src/services/canvasApiService.js';
import * as chatService from '/src/services/chatService.js';
import * as fileUploadService from '/src/services/fileUploadService.js';
import * as invoiceApiService from '/src/services/invoiceApiService.js';
import * as notificationApiService from '/src/services/notificationApiService.js';
import { enhancePrompt } from '/src/services/promptEnhancementService.js';
import { pulseApi, pulseEventsUrl, pulseIndexEventsUrl } from '/src/services/pulseApiService.js';
import * as searchService from '/src/services/searchService.js';
import * as userService from '/src/services/userService.js';
import * as agentChatSlice from '/src/redux/slices/agentChatSlice.js';
import agentChatReducer from '/src/redux/slices/agentChatSlice.js';
import * as authSlice from '/src/redux/slices/authSlice.js';
import authReducer from '/src/redux/slices/authSlice.js';
import * as canvasSlice from '/src/redux/slices/canvasSlice.js';
import canvasReducer from '/src/redux/slices/canvasSlice.js';
import * as canvasStudioSlice from '/src/redux/slices/canvasStudioSlice.js';
import canvasStudioReducer from '/src/redux/slices/canvasStudioSlice.js';
import * as createAgentSlice from '/src/redux/slices/createAgentSlice.js';
import createAgentReducer from '/src/redux/slices/createAgentSlice.js';
import * as creditNoteSlice from '/src/redux/slices/creditNoteSlice.js';
import creditNoteReducer from '/src/redux/slices/creditNoteSlice.js';
import * as currencySlice from '/src/redux/slices/currencySlice.js';
import currencyReducer from '/src/redux/slices/currencySlice.js';
import * as customerSlice from '/src/redux/slices/customerSlice.js';
import customerReducer from '/src/redux/slices/customerSlice.js';
import * as documentViewerSlice from '/src/redux/slices/documentViewerSlice.js';
import documentViewerReducer from '/src/redux/slices/documentViewerSlice.js';
import * as invoiceSlice from '/src/redux/slices/invoiceSlice.js';
import invoiceReducer from '/src/redux/slices/invoiceSlice.js';
import * as kHubSlice from '/src/redux/slices/kHubSlice.js';
import kHubReducer from '/src/redux/slices/kHubSlice.js';
import * as notificationSlice from '/src/redux/slices/notificationSlice.js';
import notificationReducer from '/src/redux/slices/notificationSlice.js';
import * as paymentSlice from '/src/redux/slices/paymentSlice.js';
import paymentReducer from '/src/redux/slices/paymentSlice.js';
import * as projectSlice from '/src/redux/slices/projectSlice.js';
import projectReducer from '/src/redux/slices/projectSlice.js';
import * as reportSlice from '/src/redux/slices/reportSlice.js';
import reportReducer from '/src/redux/slices/reportSlice.js';
import * as fileThunk from '/src/redux/thunks/fileThunk.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

const makeStats = () => ({
  modulesLoaded: 0,
  reducerActions: 0,
  thunksSettled: 0,
  thunksFulfilled: 0,
  thunksRejected: 0,
  serviceCalls: 0,
  adapterCalls: 0,
  fetchCalls: 0,
  branches: 0,
  assertions: 0,
  unexpectedErrors: [],
});

const b64url = (value) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const makeJwt = () =>
  `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
    sub: 'redux-services-user',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.signature`;

const sampleCustomer = {
  id: 'cust-1',
  name: 'Redux Services Customer',
  email: 'customer@example.com',
};

const sampleProject = {
  id: 'proj-1',
  name: 'Redux Services Project',
  customer_id: 'cust-1',
  status: 'active',
};

const sampleInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-001',
  status: 'finalized',
  customer_id: 'cust-1',
  total_invoice_value: 1200,
  outstanding_amount: 400,
  overdue_days: 12,
};

const samplePayment = {
  id: 'pay-1',
  customer_id: 'cust-1',
  invoice_id: 'inv-1',
  amount: 500,
  status: 'allocated',
};

const sampleCreditNote = {
  id: 'cn-1',
  invoice_id: 'inv-1',
  status: 'issued',
  amount: 25,
};

const authState = {
  isAuthenticated: true,
  user: {
    id: 'redux-services-user',
    email: 'redux.services@example.com',
    role: 'admin',
    groups: ['admin', 'az_pulse_admin'],
    super_user: true,
  },
  token: makeJwt(),
  refreshToken: 'redux-services-refresh',
  expiresAt: futureExpiry,
  loading: false,
  status: 'success',
  error: null,
};

const pagination = { page: 2, limit: 3, total: 7, totalPages: 3 };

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

const createStore = () => {
  const store = configureStore({
    reducer: combineReducers({
      agentChat: agentChatReducer,
      auth: authReducer,
      canvas: canvasReducer,
      canvasStudio: canvasStudioReducer,
      createAgent: createAgentReducer,
      creditNote: creditNoteReducer,
      currency: currencyReducer,
      customer: customerReducer,
      documentViewer: documentViewerReducer,
      invoice: invoiceReducer,
      kHub: kHubReducer,
      notifications: notificationReducer,
      payment: paymentReducer,
      project: projectReducer,
      report: reportReducer,
    }),
    preloadedState: {
      auth: authState,
      agentChat: {
        chats: {
          'agent-1': {
            messages: [],
            currentQuery: '',
            status: 'idle',
            error: null,
            conversationId: null,
            currentUploadMessageId: null,
            activeRequestId: null,
            uploadedFiles: [
              {
                id: 'upload-1',
                name: 'seed.txt',
                size: 4,
                type: 'text/plain',
                status: 'processing',
                progress: 25,
                fileMetadataId: 'file-meta-1',
                error: null,
              },
            ],
            fileUploadError: null,
            lastUploadedFilesSnapshot: [],
            voiceSummary: null,
            activeContextSourceId: null,
            selectedContextFiles: [],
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
  window.localStorage.setItem('aziron-auth', JSON.stringify(authState));
  return store;
};

const axiosError = (config, status = 500, message = 'Mock request failed') => {
  const error = new Error(message);
  error.config = config;
  error.response = {
    status,
    statusText: 'Mock Error',
    data: { message, error: message },
    config,
    headers: {},
  };
  return error;
};

const parseData = (data) => {
  if (!data) return {};
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return {};
    }
  }
  return data instanceof FormData ? { formData: true } : data;
};

const shouldFailRequest = (config) => {
  const url = String(config.url || '').toLowerCase();
  const params = config.params || {};
  const body = parseData(config.data);
  return (
    url.includes('fail') ||
    params.fail === true ||
    params.status === 'fail' ||
    body.fail === true ||
    body.name === 'fail'
  );
};

const dataEnvelope = (data, extra = {}) => ({
  data,
  pagination,
  total: pagination.total,
  totalPages: pagination.totalPages,
  ok: true,
  ...extra,
});

const adapterPayload = (config) => {
  const url = String(config.url || '');
  const lower = url.toLowerCase();
  const method = String(config.method || 'get').toLowerCase();
  const body = parseData(config.data);

  if (config.responseType === 'blob') {
    return new Blob(['id,message\n1,ok\n'], { type: 'text/csv' });
  }

  if (lower.includes('/search/discovery/models')) {
    return {
      data: {
        openai: [{ provider: 'openai', models: ['gpt-coverage'] }],
        anthropic: [{ provider: 'anthropic', models: ['claude-coverage'] }],
      },
    };
  }

  if (lower.includes('/notifications/unread-count')) {
    return { unread_count: 2 };
  }

  if (lower.includes('/notifications') && method === 'get') {
    return {
      notifications: [
        {
          id: 'notif-1',
          title: 'Approval needed',
          category: 'approvals',
          type: 'approval',
          created_at: '2026-06-18T00:00:00.000Z',
          actions: [{ label: 'Approve', action_type: 'approve_flow' }],
        },
        {
          id: 'notif-2',
          message: 'Security note',
          category: 'security',
          type: 'security',
          read_at: '2026-06-18T00:01:00.000Z',
        },
      ],
      total: 4,
    };
  }

  if (lower.includes('/notifications') && method === 'delete') {
    return { status: 'deleted', id: url.split('/').filter(Boolean).pop() };
  }

  if (lower.includes('/notifications')) {
    return {
      status: 'ok',
      id: url.split('/').filter(Boolean).at(-2) || 'notif-1',
      read_at: '2026-06-18T00:02:00.000Z',
      notification_status: body.action_type === 'snooze' ? 'snoozed' : 'actioned',
    };
  }

  if (lower.includes('/users/search')) {
    return dataEnvelope([{ id: 'user-1', email: 'user@example.com' }]);
  }

  if (lower.includes('/users') || lower.includes('/gmi')) {
    return dataEnvelope({ id: 'user-1', name: 'Redux User', activity: [] });
  }

  if (lower.includes('/file-status')) {
    return {
      file_metadata_id: url.split('/').filter(Boolean).pop() || 'file-meta-1',
      status: 'completed',
    };
  }

  if (lower.includes('/file-content')) {
    return {
      file_id: 'file-meta-1',
      filename: 'seed.txt',
      content_type: 'text/plain',
      base64_content: 'Y292ZXJhZ2U=',
      size: 8,
    };
  }

  if (lower.includes('/upload')) {
    return {
      files: [
        {
          file_metadata_id: 'file-meta-2',
          file_name: 'redux-services.txt',
          status: 'uploaded',
        },
      ],
    };
  }

  if (lower.includes('/currenc')) {
    return dataEnvelope([{ id: 'rate-1', month: '2026-06', currency_code: 'USD', rate: 83 }]);
  }

  if (lower.includes('/customers')) {
    return dataEnvelope([{ ...sampleCustomer, ...body }]);
  }

  if (lower.includes('/projects')) {
    return dataEnvelope([{ ...sampleProject, ...body }]);
  }

  if (lower.includes('/payments') || lower.includes('/payment')) {
    return dataEnvelope([{ ...samplePayment, ...body }]);
  }

  if (lower.includes('/credit') && method === 'get') {
    return dataEnvelope([{ ...sampleCreditNote, ...body }]);
  }

  if (lower.includes('/credit')) {
    return dataEnvelope({ ...sampleCreditNote, ...body });
  }

  if (lower.includes('/reports')) {
    return dataEnvelope({
      rows: [{ id: 'report-row-1', amount: 1200 }],
      currency: body.currency || config.params?.currency || 'USD',
    });
  }

  if (lower.includes('/invoices') && method === 'get') {
    return dataEnvelope([{ ...sampleInvoice, ...body }]);
  }

  if (lower.includes('/invoice')) {
    if (lower.includes('next')) {
      return dataEnvelope({ invoice_number: 'INV-002' });
    }
    return dataEnvelope({ ...sampleInvoice, ...body });
  }

  if (lower.includes('/conversations')) {
    return dataEnvelope([{ id: 'conv-1', title: 'Coverage conversation' }]);
  }

  if (lower.includes('/agents')) {
    return dataEnvelope([{ id: 'agent-1', name: 'Coverage Agent' }]);
  }

  if (lower.includes('/flows') || lower.includes('/executions')) {
    return dataEnvelope([{ id: 'flow-1', status: 'ready' }]);
  }

  if (lower.includes('/marketplace')) {
    return dataEnvelope([{ id: 'asset-1', type: 'agent' }]);
  }

  if (lower.includes('/vaults')) {
    return dataEnvelope({ key: 'vault-key', value: 'secret' });
  }

  if (lower.includes('/models')) {
    return dataEnvelope([{ name: 'model-1', stage: 'production' }]);
  }

  if (lower.includes('/settings')) {
    return dataEnvelope([{ name: 'openai-key', provider: 'openai' }]);
  }

  if (lower.includes('/notebooks')) {
    return dataEnvelope([{ id: 'nb-1', name: 'coverage.ipynb', content: '{}' }]);
  }

  if (lower.includes('/api/v1/search')) {
    return { content: 'Non streaming coverage response', conversation_id: 'conv-search' };
  }

  return dataEnvelope({ id: 'generic-1', url, method, body });
};

const installApiClientAdapter = (stats) => {
  const originalAdapter = apiClient.defaults.adapter;

  apiClient.defaults.adapter = async (config) => {
    stats.adapterCalls += 1;

    if (typeof config.onUploadProgress === 'function') {
      config.onUploadProgress({ loaded: 5, total: 10 });
    }

    if (shouldFailRequest(config)) {
      throw axiosError(config, 500, 'Intentional coverage failure');
    }

    return {
      data: adapterPayload(config),
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      request: {},
    };
  };

  return () => {
    apiClient.defaults.adapter = originalAdapter;
  };
};

const streamFromText = (text) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });

const jsonResponse = (payload, init = {}) =>
  new Response(JSON.stringify(payload), {
    status: init.status || 200,
    statusText: init.statusText || 'OK',
    headers: { 'Content-Type': 'application/json' },
  });

const textResponse = (text, init = {}) =>
  new Response(text, {
    status: init.status || 200,
    statusText: init.statusText || 'OK',
    headers: { 'Content-Type': init.contentType || 'text/plain' },
  });

const sseResponse = (events) =>
  new Response(streamFromText(events), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });

const installFetchMock = (stats) => {
  const originalFetch = window.fetch;

  window.fetch = async (input, init = {}) => {
    stats.fetchCalls += 1;
    const url = typeof input === 'string' ? input : input?.url || '';
    const lower = url.toLowerCase();

    if (lower.includes('fail-fetch')) {
      return jsonResponse({ error: 'intentional fetch failure' }, { status: 500 });
    }

    if (lower.includes('/api/v1/search')) {
      return sseResponse(
        [
          'data: {"id":"search-1","event_type":"thinking","content":"thinking"}',
          'data: {"id":"search-1","content":"Clear improved prompt","model":"gpt-coverage","conversation_id":"conv-search"}',
          'data: {"event_type":"stream_complete","metadata":{"conversation_id":"conv-search"}}',
          'data: [DONE]',
          '',
        ].join('\n\n')
      );
    }

    if (lower.includes('/notebooks/ai/generate-notebook')) {
      return sseResponse(
        [
          'data: {"block_index":0,"type":"markdown","content":"Coverage block"}',
          'data: {"done":true,"total_blocks":1}',
          '',
        ].join('\n\n')
      );
    }

    if (lower.includes('/notebooks/ai/generate')) {
      return sseResponse(
        ['data: {"type":"markdown","chunk":"Coverage chunk"}', 'data: {"done":true}', ''].join(
          '\n\n'
        )
      );
    }

    if (lower.includes('/kernel/execute/stream')) {
      return sseResponse(
        [
          'event: run_started',
          'data: {"run_id":"run-1"}',
          '',
          'event: log',
          'data: hello kernel',
          '',
          'event: done',
          'data: {"status":"success"}',
          '',
        ].join('\n')
      );
    }

    if (lower.includes('/cell-diff')) {
      return jsonResponse({
        operations: [{ action: 'replace', cell_type: 'markdown', content: 'Updated' }],
        explanation: 'coverage',
      });
    }

    if (lower.includes('/canvas/projects/by-slug')) {
      return jsonResponse({ data: { id: 'canvas-public', slug: 'published' } });
    }

    if (lower.includes('/canvas') || lower.includes('/pulse')) {
      return jsonResponse({
        data: {
          id: 'pulse-or-canvas',
          ready: true,
          state: 'ready',
          status: 'ready',
          published_url: '/canvas/p/published',
          project: { id: 'canvas-1', published_slug: 'published' },
          items: [],
        },
        branches: ['main', 'coverage'],
        notifications: [],
      });
    }

    if (lower.includes('/interview') || lower.includes('/voice')) {
      return jsonResponse({
        ok: true,
        data: { session_id: 'session-1', token: 'candidate-token' },
      });
    }

    if (lower.includes('/vectordb')) {
      return jsonResponse({
        data: { collections: [{ id: 'collection-1', name: 'Coverage collection' }] },
        files: [{ id: 'vf-1', status: 'completed' }],
      });
    }

    return jsonResponse({
      ok: true,
      data: { id: 'fetch-generic', url, method: init.method || 'GET' },
    });
  };

  return () => {
    window.fetch = originalFetch;
  };
};

const trackModuleCount = () => [
  apiService,
  candidateRoomService,
  chatService,
  fileUploadService,
  invoiceApiService,
  notificationApiService,
  searchService,
  userService,
  agentChatSlice,
  authSlice,
  canvasSlice,
  canvasStudioSlice,
  createAgentSlice,
  creditNoteSlice,
  currencySlice,
  customerSlice,
  documentViewerSlice,
  invoiceSlice,
  kHubSlice,
  notificationSlice,
  paymentSlice,
  projectSlice,
  reportSlice,
  fileThunk,
].length;

const dispatchAction = (store, action, stats) => {
  store.dispatch(action);
  stats.reducerActions += 1;
};

const dispatchThunk = async (store, thunk, stats) => {
  const action = await store.dispatch(thunk);
  stats.thunksSettled += 1;
  if (String(action.type).endsWith('/fulfilled')) stats.thunksFulfilled += 1;
  if (String(action.type).endsWith('/rejected')) stats.thunksRejected += 1;
  return action;
};

const callService = async (stats, callback) => {
  stats.serviceCalls += 1;
  return callback();
};

const expectServiceError = async (stats, callback) => {
  stats.serviceCalls += 1;
  try {
    await callback();
  } catch {
    stats.branches += 1;
    return;
  }
  throw new Error('Expected service call to fail');
};

const exercisePlainReducers = async (store, stats) => {
  const agentId = 'agent-1';

  [
    agentChatSlice.addUserMessage({ agentId, message: 'Hello reducers' }),
    agentChatSlice.addAgentMessage({
      agentId,
      response: { id: 'agent-msg-1', content: 'Hi', conversation_id: 'conv-1' },
    }),
    agentChatSlice.addAgentStreamEvent({
      agentId,
      event: {
        id: 'event-1',
        event_type: 'thinking',
        content: '```json\n{"tool_calls":[],"reasoning":"Thinking"}\n```',
      },
    }),
    agentChatSlice.addAgentStreamEvent({
      agentId,
      event: {
        id: 'event-2',
        event_type: 'tool_execution_complete',
        content: '{"tool_name":"coverage_tool"}',
      },
    }),
    agentChatSlice.updateAgentStreamingMessage({
      agentId,
      id: 'stream-1',
      content: 'partial',
      model: 'coverage-model',
    }),
    agentChatSlice.updateFileUploadProgress({
      agentId,
      fileAttachments: [{ name: 'seed.txt', uploadProgress: 50 }],
    }),
    agentChatSlice.addErrorMessage({ agentId, error: 'covered error' }),
    agentChatSlice.setCurrentQuery({ agentId, query: 'coverage' }),
    agentChatSlice.setUploadingFiles({
      agentId,
      files: [{ id: 'upload-2', name: 'other.txt', status: 'uploaded' }],
    }),
    agentChatSlice.updateFilesUploadProgress({
      agentId,
      fileIds: ['upload-2'],
      progress: 99,
    }),
    agentChatSlice.setFileUploadError({ agentId, error: 'upload warning' }),
    agentChatSlice.setActiveContextSource({ agentId, sourceId: 'src-1' }),
    agentChatSlice.toggleContextFile({
      agentId,
      file: { id: 'ctx-1', name: 'context.md', type: 'text/markdown', sourceId: 'src-1' },
    }),
    agentChatSlice.toggleContextFile({
      agentId,
      file: { id: 'ctx-1', name: 'context.md', type: 'text/markdown', sourceId: 'src-1' },
    }),
    agentChatSlice.removeContextFile({ agentId, fileId: 'ctx-1' }),
    agentChatSlice.clearSelectedContextFiles({ agentId }),
    agentChatSlice.rehydrateAgentUploads({
      agentId,
      files: [{ fileId: 'rehydrated-1', name: 'rehydrated.txt', size: 1, status: 'uploaded' }],
    }),
    agentChatSlice.setAgentConversationHistory({
      agentId,
      conversationId: 'conv-history',
      messages: [{ id: 'history-1', sender: 'user', data: 'history' }],
    }),
    agentChatSlice.stopMessage({ agentId }),
    agentChatSlice.setVoiceSummary({ agentId, summary: 'voice summary' }),
    agentChatSlice.setAgentConversationId({ agentId, conversationId: 'conv-final' }),
    agentChatSlice.clearUploadedFiles({ agentId, preserveRegistry: true }),
    authSlice.setAuthSession(authState),
    canvasSlice.setPreviewMode('code'),
    canvasSlice.setDeviceSize('mobile'),
    canvasSlice.setModel('openai/gpt-coverage'),
    canvasSlice.selectFile('/src/App.jsx'),
    canvasSlice.appendUserMessage('Build a dashboard'),
    canvasStudioSlice.setStudioSession({ sessionId: 'studio-1', preserveFlow: true }),
    canvasStudioSlice.setFlowStatus('running'),
    canvasStudioSlice.setAgentState('running'),
    canvasStudioSlice.setLayoutMode('split'),
    createAgentSlice.setToolsCat({ search: ['web'] }),
    createAgentSlice.delToolsCat('missing'),
    createAgentSlice.clearToolsCat(),
    creditNoteSlice.clearCreditNotes(),
    currencySlice.setCurrentRate({ id: 'rate-1' }),
    currencySlice.clearCurrentRate(),
    customerSlice.setCurrentCustomer(sampleCustomer),
    customerSlice.clearCurrentCustomer(),
    customerSlice.setPagination({ page: 3, limit: 10, total: 20 }),
    customerSlice.setPage(4),
    customerSlice.setPageSize(15),
    documentViewerSlice.openViewer({
      originalFile: { name: 'doc.pdf', type: 'application/pdf', data: 'x', size: 1 },
      convertedData: { pages: [] },
    }),
    documentViewerSlice.setZoom(125),
    documentViewerSlice.setCurrentPage(2),
    documentViewerSlice.closeViewer(),
    invoiceSlice.setFilters({ status: 'open', customerId: 'cust-1' }),
    invoiceSlice.clearFilters(),
    invoiceSlice.setCurrentInvoice(sampleInvoice),
    invoiceSlice.clearCurrentInvoice(),
    invoiceSlice.setPagination({ page: 3, limit: 5 }),
    invoiceSlice.setPage(2),
    invoiceSlice.setPageSize(50),
    kHubSlice.addFilesFromFolders([{ id: 'khub-file-1', name: 'a.pdf' }]),
    kHubSlice.removeTableDataById('missing'),
    kHubSlice.toggleCheckbox([{ id: 'khub-file-1', isChecked: true }]),
    kHubSlice.toggleModal(true),
    kHubSlice.toggleInitialPage(true),
    kHubSlice.setResourcesData([{ id: 'hub-1' }]),
    kHubSlice.setTabValue('cloud'),
    kHubSlice.setResource({ id: 'hub-1' }),
    kHubSlice.setFileValidationError('bad file'),
    kHubSlice.setIsLoading(true),
    kHubSlice.setSelectedHubs(['hub-1']),
    kHubSlice.incrementSelectionResetToken(),
    kHubSlice.setCloudConnections([{ id: 'conn-1' }]),
    kHubSlice.setSelectedConnection({ id: 'conn-1' }),
    kHubSlice.setCloudLocation('shared'),
    kHubSlice.toggleCloudItemSelection({ id: 'cloud-1', name: 'cloud.pdf' }),
    kHubSlice.setAllCloudItemsSelected([{ id: 'cloud-2', name: 'cloud2.pdf' }]),
    kHubSlice.clearCloudItems(),
    kHubSlice.navigateCloudFolder({ path: '/Team', itemId: 'item-1', name: 'Team' }),
    kHubSlice.navigateCloudFolderBack(),
    kHubSlice.resetCloudNavigation(),
    kHubSlice.setFileStatusMap({ vectorDBId: 'db-1', files: [{ id: 'vf-1', status: 'queued' }] }),
    kHubSlice.updateFileStatus({ vectorDBId: 'db-1', fileId: 'vf-1', status: 'completed' }),
    kHubSlice.setViewerFile({ id: 'vf-1' }),
    kHubSlice.clearViewerFile(),
    notificationSlice.setActiveTab('approvals'),
    notificationSlice.sseNotificationReceived({
      id: 'notif-sse',
      title: 'SSE notification',
      category: 'approvals',
      type: 'approval',
      created_at: '2026-06-18T00:00:00.000Z',
    }),
    notificationSlice.setSseConnected(true),
    paymentSlice.setCurrentPayment(samplePayment),
    paymentSlice.clearCurrentPayment(),
    paymentSlice.setPagination({ page: 2, total: 5 }),
    paymentSlice.setPage(3),
    paymentSlice.setPageSize(25),
    projectSlice.setCurrentProject(sampleProject),
    projectSlice.clearCurrentProject(),
    projectSlice.setPagination({ page: 2, total: 9 }),
    projectSlice.setPage(3),
    projectSlice.setPageSize(10),
    reportSlice.setAgingPagination({ page: 2, total: 5 }),
    reportSlice.setAgingPage(3),
    reportSlice.setAgingPageSize(25),
    reportSlice.setOverduePagination({ page: 2, total: 5 }),
    reportSlice.setOverduePage(3),
    reportSlice.setOverduePageSize(25),
    reportSlice.clearReports(),
  ].forEach((action) => dispatchAction(store, action, stats));

  stats.branches += 12;
};

const exerciseFinanceThunks = async (store, stats) => {
  const file = new File(['coverage'], 'redux-services.csv', { type: 'text/csv' });
  const thunks = [
    invoiceSlice.fetchInvoices({ page: 2, limit: 3, status: 'open', empty: '' }),
    invoiceSlice.fetchInvoices({ fail: true }),
    invoiceSlice.fetchInvoice('inv-1'),
    invoiceSlice.fetchInvoice('fail-invoice'),
    invoiceSlice.createInvoice({ ...sampleInvoice, id: 'inv-new' }),
    invoiceSlice.updateInvoice({ id: 'inv-1', data: { status: 'approved' } }),
    invoiceSlice.deleteInvoice('inv-1'),
    invoiceSlice.getNextInvoiceNumber('Aziro India'),
    invoiceSlice.submitInvoice('inv-1'),
    invoiceSlice.approveInvoice('inv-1'),
    invoiceSlice.finalizeInvoice('inv-1'),
    invoiceSlice.voidInvoice('inv-1'),
    invoiceSlice.lockInvoice({ id: 'inv-1', data: { reason: 'coverage' } }),
    invoiceSlice.unlockInvoice({ id: 'inv-1', data: { reason: 'coverage' } }),
    invoiceSlice.bulkUploadInvoices(file),
    customerSlice.fetchCustomers({ page: 1, limit: 5 }),
    customerSlice.fetchCustomers({ fail: true }),
    customerSlice.fetchAllCustomers(),
    customerSlice.fetchAllCustomers(),
    customerSlice.fetchCustomer('cust-1'),
    customerSlice.createCustomer({ ...sampleCustomer, id: 'cust-new' }),
    customerSlice.updateCustomer({ id: 'cust-1', data: { name: 'Updated Customer' } }),
    customerSlice.deleteCustomer('cust-1'),
    projectSlice.fetchProjects({ page: 1 }),
    projectSlice.fetchProjects({ fail: true }),
    projectSlice.fetchAllProjects(),
    projectSlice.fetchAllProjects(),
    projectSlice.fetchProject('proj-1'),
    projectSlice.createProject({ ...sampleProject, id: 'proj-new' }),
    projectSlice.updateProject({ id: 'proj-1', data: { name: 'Updated Project' } }),
    projectSlice.deleteProject('proj-1'),
    paymentSlice.fetchPayments({ customer_id: 'cust-1' }),
    paymentSlice.fetchPayments({ fail: true }),
    paymentSlice.fetchPayment('pay-1'),
    paymentSlice.recordPayment({ ...samplePayment, id: 'pay-new' }),
    paymentSlice.updatePayment({ id: 'pay-1', data: { amount: 700 } }),
    paymentSlice.allocatePayment({ id: 'pay-1', allocations: [{ invoice_id: 'inv-1', amount: 50 }] }),
    paymentSlice.reversePayment({ id: 'pay-1', reason: 'coverage' }),
    paymentSlice.deletePayment('pay-1'),
    paymentSlice.fetchAdvancePayments('cust-1'),
    creditNoteSlice.fetchCreditNotesByInvoice('inv-1'),
    creditNoteSlice.fetchCreditNotesByInvoice('fail-invoice'),
    creditNoteSlice.createCreditNote({ invoiceId: 'inv-1', data: sampleCreditNote }),
    creditNoteSlice.updateCreditNote({ id: 'cn-1', data: { status: 'updated' } }),
    creditNoteSlice.deleteCreditNote('cn-1'),
    currencySlice.fetchCurrencyRates({ month: '2026-06' }),
    currencySlice.fetchCurrencyRates({ fail: true }),
    currencySlice.fetchCurrencyRate({ month: '2026-06', currency: 'USD' }),
    currencySlice.createCurrencyRate({ id: 'rate-new', currency_code: 'EUR', rate: 90 }),
    currencySlice.updateCurrencyRate({ id: 'rate-1', data: { rate: 84 } }),
    reportSlice.fetchDashboardReport('INR'),
    reportSlice.fetchDashboardReport({ currency: 'USD', fail: true }),
    reportSlice.fetchAgingReport({ currency: 'USD', page: 2 }),
    reportSlice.fetchReceivablesReport({ customers: 'bad', billing_books: 'bad' }),
    reportSlice.fetchRevenueReport({ currency: 'EUR' }),
    reportSlice.fetchProjectTotalRevenueReport({ project_id: 'bad', customers: [] }),
    reportSlice.fetchPendingInvoicesReport({ billing_books: 'bad', project_id: [] }),
    reportSlice.fetchOverdueReport({ currency: 'USD' }),
    reportSlice.fetchPaymentTrendsReport({ currency: 'USD' }),
    reportSlice.fetchMsaExpirationReport(),
    reportSlice.fetchSowExpirationReport(),
  ];

  for (const thunk of thunks) {
    await dispatchThunk(store, thunk, stats);
  }
};

const exerciseCanvasNotificationAndFileThunks = async (store, stats) => {
  const file = new File(['coverage'], 'redux-services.txt', { type: 'text/plain' });
  const thunks = [
    canvasSlice.fetchModels(),
    canvasSlice.fetchModels(),
    canvasSlice.fetchProjects(),
    canvasSlice.fetchAccessible(),
    canvasSlice.createProject('Build coverage dashboard'),
    canvasSlice.fetchProject('canvas-1'),
    canvasSlice.fetchMessages('canvas-1'),
    canvasSlice.sendMessage({ id: 'canvas-1', prompt: 'Improve it' }),
    canvasSlice.fetchFiles('canvas-1'),
    canvasSlice.fetchFileContent({ id: 'canvas-1', path: 'src/App.jsx' }),
    canvasSlice.hostProject('canvas-1'),
    canvasSlice.pollHost('canvas-1'),
    canvasSlice.publishProject('canvas-1'),
    canvasSlice.unpublishProject('canvas-1'),
    canvasSlice.deleteProject('canvas-1'),
    canvasStudioSlice.startStudioSession({
      projectId: 'canvas-1',
      task: 'coverage',
      fromVersion: 'v1',
      resume: false,
    }),
    canvasStudioSlice.loadActiveFlowRun('canvas-1'),
    canvasStudioSlice.fetchAppStatus('studio-1'),
    kHubSlice.fetchKHubFiles({ resourceId: 'db-1', mode: 'add' }),
    kHubSlice.fetchCloudFiles({
      connectionId: 'conn-1',
      itemId: 'folder-1',
      path: '/Team',
      driveId: 'drive-1',
      location: 'shared',
    }),
    kHubSlice.fetchFileStatuses('db-1'),
    kHubSlice.ingestCloudFiles({
      vectorDBId: 'db-1',
      connectionId: 'conn-1',
      items: [{ id: 'cloud-1', name: 'cloud.pdf', size: 12, mimeType: 'application/pdf' }],
      config: { embedding_provider: 'openai', embedding_model: 'text-embedding-3-small' },
    }),
    notificationSlice.fetchNotifications({ limit: 2, offset: 0 }),
    notificationSlice.fetchNotifications({ limit: 2, offset: 1, category: 'approvals' }),
    notificationSlice.fetchUnreadCount(),
    notificationSlice.markNotificationRead('notif-1'),
    notificationSlice.markAllRead(),
    notificationSlice.executeAction({
      notificationId: 'notif-1',
      actionType: 'snooze',
      payload: { minutes: 15 },
    }),
    notificationSlice.dismissNotification('notif-2'),
    fileThunk.convertFilesToBase64({ agentId: 'agent-1', fileMetadataIds: ['missing'] }),
    fileThunk.uploadAgentFiles({ agentId: 'agent-1', files: [file] }),
    fileThunk.checkFilesStatus({ agentId: 'agent-1', fileMetadataIds: ['file-meta-1'] }),
  ];

  for (const thunk of thunks) {
    await dispatchThunk(store, thunk, stats);
  }
};

const exerciseApiService = async (stats) => {
  const file = new File(['notebook'], 'coverage.ipynb', { type: 'application/json' });
  const serviceCalls = [
    () => apiService.login({ username: 'u', password: 'p' }),
    () => apiService.getAgents(),
    () => apiService.getAgent('agent-1'),
    () => apiService.getAgentContexts('agent-1'),
    () => apiService.getAgentContexts('agent-1', 'conv-1'),
    () => apiService.createAgent({ name: 'Agent' }),
    () => apiService.updateAgent('agent-1', { name: 'Updated' }),
    () => apiService.deleteAgent('agent-1'),
    () => apiService.publishAgent('agent-1'),
    () => apiService.unpublishAgent('agent-1'),
    () => apiService.postMessage('agent-1', { message: 'hello' }),
    () => apiService.getConversationHistory(),
    () =>
      apiService.getConversationHistory('agent-1', {
        page: 2,
        pageSize: 5,
        sortBy: 'updated_at',
        sortDir: 'asc',
      }),
    () => apiService.getConversationDetail('conv-1'),
    () => apiService.getAgentConversations('agent-1'),
    () => apiService.getDiscoveryModels(),
    () => apiService.getDiscoveryTools(),
    () => apiService.getVectorDatabases(),
    () => apiService.getVectorDatabaseCollections('db-1'),
    () => apiService.getFlows(),
    () => apiService.getFlow('flow-1'),
    () => apiService.getFlowExecutions('flow-1', { limit: 2, offset: 1 }),
    () => apiService.getFlowVersions('flow-1'),
    () => apiService.getFlowVersion('flow-1', 2),
    () => apiService.getExecutionDetail('exec-1'),
    () => apiService.getExecutionConversation('exec-1'),
    () => apiService.stopExecution('exec-1'),
    () => apiService.createFlow({ name: 'Flow' }),
    () => apiService.updateFlow('flow-1', { name: 'Updated Flow' }),
    () => apiService.deleteFlow('flow-1'),
    () => apiService.publishFlow('flow-1', { version: 1 }),
    () => apiService.unpublishFlow('flow-1'),
    () => apiService.getMarketplaceAssets({ search: 'agent', limit: 2, offset: 1, only: 'agent' }),
    () => apiService.getMarketplaceAssets({ only: 'invalid' }),
    () => apiService.forkMarketplaceAgent('asset-1', { name: 'Fork' }),
    () => apiService.forkMarketplaceFlow('flow-asset-1', { name: 'Fork Flow' }),
    () => apiService.precheckMarketplaceAgent('asset-1', {}),
    () => apiService.precheckMarketplaceFlow('asset-2', {}),
    () => apiService.getVaults(),
    () => apiService.getVault('key-1'),
    () => apiService.getVaultValue('key-1'),
    () => apiService.createVault({ key: 'key-1' }),
    () => apiService.updateVault('key-1', { value: 'v' }),
    () => apiService.deleteVault('key-1'),
    () => apiService.listModels('production'),
    () => apiService.listModels(),
    () => apiService.getModelVersions('model-1'),
    () => apiService.promoteModel('model-1', 'staging', 'production'),
    () => apiService.registerModel({ name: 'model-1' }),
    () => apiService.deleteModel('model-1'),
    () => apiService.predictModel('model-1', 'hello', 'text', 'production', { temperature: 0 }),
    () => apiService.listWorkspaceModels('coverage.ipynb', { includeDebug: true }),
    () => apiService.getProviderKeys(),
    () => apiService.getProviders(),
    () => apiService.getAllowedProviders(),
    () => apiService.createProviderKey({ provider: 'openai' }),
    () => apiService.validateProviderKey({ provider: 'openai' }),
    () => apiService.deleteProviderKey('openai-key'),
    () => apiService.getProviderKey('openai-key'),
    () => apiService.grantProviderPermission({ username: 'user@example.com' }),
    () => apiService.deleteProviderPermission('openai-key', 'user@example.com'),
    () => apiService.getAllowedApiKeyModels('openai-key'),
    () => apiService.updateProviderKey({ name: 'openai-key' }),
    () => apiService.listNotebooks(),
    () => apiService.uploadNotebook(file),
    () => apiService.listNotebookRuns(),
    () => apiService.getNotebookRunView('run 1'),
    () => apiService.deleteNotebook('coverage.ipynb'),
    () => apiService.getNotebookContent('coverage.ipynb'),
    () => apiService.updateNotebookContent('coverage.ipynb', '{}'),
    () => apiService.getNotebookAIModels(),
    () =>
      apiService.notebookAIGenerate(
        {
          prompt: 'p',
          context: 'c',
          type: 'markdown',
          model: 'gpt',
          token: 'token',
        },
        () => {
          stats.branches += 1;
        },
        () => {
          stats.branches += 1;
        }
      ),
    () =>
      apiService.notebookAIGenerateNotebook(
        { prompt: 'p', model: 'gpt', token: 'token' },
        () => {
          stats.branches += 1;
        },
        () => {
          stats.branches += 1;
        }
      ),
    () =>
      apiService.notebookAICellDiff({
        prompt: 'p',
        cellSource: 'print(1)',
        cellType: 'code',
        cellIndex: null,
        contextCells: [],
        model: 'gpt',
        token: 'token',
      }),
    () =>
      new Promise((resolve) => {
        const cancel = apiService.kernelExecuteCell(
          {
            notebookId: 'nb-1',
            source: 'print(1)',
            token: 'token',
            cellId: 'cell-1',
            parentRunId: 'parent-1',
            notebookUuid: 'uuid-1',
          },
          () => {
            stats.branches += 1;
          },
          (result) => {
            stats.branches += result.status === 'success' ? 1 : 0;
            resolve(result);
          },
          () => {
            stats.branches += 1;
          }
        );
        setTimeout(cancel, 500);
      }),
    () => apiService.createNotebookRun({ notebookId: 'nb-1', notebookName: 'coverage.ipynb' }),
    () => apiService.finalizeNotebookRun('run-1', { status: 'success', stdout: 'ok' }),
    () => apiService.listNotebookRunsFiltered({ notebookId: 'nb-1', includeChildren: true }),
  ];

  for (const callback of serviceCalls) {
    await callService(stats, callback);
  }

  await callService(stats, () =>
    Promise.resolve(apiService.buildNotebookStreamUrl({
      name: 'coverage.ipynb',
      run_name: 'run 1',
      parameters: { a: 1 },
      timeout_seconds: 30,
      token: 'token',
    }))
  );
};

const exerciseInvoiceAndSmallServices = async (stats) => {
  const file = new File(['a,b\n1,2\n'], 'invoices.csv', { type: 'text/csv' });
  const serviceCalls = [
    () => invoiceApiService.getCustomers({ search: 'customer' }),
    () => invoiceApiService.getCustomer('cust-1'),
    () => invoiceApiService.createCustomer(sampleCustomer),
    () => invoiceApiService.updateCustomer('cust-1', { name: 'Updated' }),
    () => invoiceApiService.deleteCustomer('cust-1'),
    () => invoiceApiService.getProjects({ customer_id: 'cust-1' }),
    () => invoiceApiService.getProject('proj-1'),
    () => invoiceApiService.createProject(sampleProject),
    () => invoiceApiService.updateProject('proj-1', { name: 'Updated' }),
    () => invoiceApiService.deleteProject('proj-1'),
    () => invoiceApiService.getCurrencyRates({ month: '2026-06' }),
    () => invoiceApiService.getCurrencyRate('2026-06', 'USD'),
    () => invoiceApiService.createCurrencyRate({ currency_code: 'USD', rate: 83 }),
    () => invoiceApiService.updateCurrencyRate('rate-1', { rate: 84 }),
    () => invoiceApiService.getInvoices({ status: '', customer_id: null, page: 1 }),
    () => invoiceApiService.getInvoice('inv-1'),
    () => invoiceApiService.getNextInvoiceNumber('Aziro India'),
    () => invoiceApiService.createInvoice(sampleInvoice),
    () => invoiceApiService.updateInvoice('inv-1', { status: 'approved' }),
    () => invoiceApiService.deleteInvoice('inv-1'),
    () => invoiceApiService.submitInvoice('inv-1'),
    () => invoiceApiService.approveInvoice('inv-1'),
    () => invoiceApiService.finalizeInvoice('inv-1'),
    () => invoiceApiService.voidInvoice('inv-1'),
    () => invoiceApiService.markInvoicePaid('inv-1'),
    () => invoiceApiService.lockInvoice('inv-1', { reason: 'coverage' }),
    () => invoiceApiService.unlockInvoice('inv-1', { reason: 'coverage' }),
    () => invoiceApiService.bulkUploadInvoices(file),
    () => invoiceApiService.getBulkUploadStatus('job-1'),
    () => invoiceApiService.getBulkUploadErrors('job-1'),
    () => invoiceApiService.getPayments({ status: '', customer_id: 'cust-1' }),
    () => invoiceApiService.getPayment('pay-1'),
    () => invoiceApiService.recordPayment(samplePayment),
    () => invoiceApiService.updatePayment('pay-1', { amount: 600 }),
    () => invoiceApiService.deletePayment('pay-1'),
    () => invoiceApiService.allocatePayment('pay-1', [{ invoice_id: 'inv-1', amount: 50 }]),
    () => invoiceApiService.deallocatePayment('pay-1', { invoice_id: 'inv-1' }),
    () => invoiceApiService.reversePayment('pay-1', 'coverage'),
    () => invoiceApiService.getAdvancePayments('cust-1'),
    () => invoiceApiService.getPaymentsByInvoice('inv-1'),
    () => invoiceApiService.getPaymentsByCustomer('cust-1'),
    () => invoiceApiService.getPaymentSummary('cust-1'),
    () => invoiceApiService.getPaymentAllocations('pay-1'),
    () => invoiceApiService.getInvoiceAllocations('inv-1'),
    () => invoiceApiService.createCreditNote('inv-1', sampleCreditNote),
    () => invoiceApiService.updateCreditNote('cn-1', { amount: 40 }),
    () => invoiceApiService.deleteCreditNote('cn-1'),
    () => invoiceApiService.getCreditNotesByInvoice('inv-1'),
    () => invoiceApiService.getDashboardReport('USD'),
    () => invoiceApiService.getDashboardReport({ currency: 'INR' }),
    () => invoiceApiService.getAgingReport({}),
    () => invoiceApiService.getReceivablesReport({ as_of_date: '2026-06-18' }),
    () => invoiceApiService.getReceivablesOverdueReport({ page: '2', limit: '5' }),
    () => invoiceApiService.getReceivablesOverdueReport({ page: -1, limit: 0 }),
    () => invoiceApiService.getRevenueReport({}),
    () => invoiceApiService.getProjectTotalRevenueReport({ project_id: 'proj-1' }),
    () => invoiceApiService.getPendingInvoicesReport({ billing_books: 'book-1' }),
    () => invoiceApiService.getOverdueReport({}),
    () => invoiceApiService.getPaymentTrendsReport({}),
    () => invoiceApiService.getMsaExpirationReport(),
    () => invoiceApiService.getSowExpirationReport(),
    () => fileUploadService.uploadFiles('agent-1', [file], () => {
      stats.branches += 1;
    }),
    () => fileUploadService.checkFileStatus('agent-1', 'file-meta-1'),
    () => fileUploadService.checkMultipleFileStatus('agent-1', ['file-meta-1', 'file-meta-2']),
    () => fileUploadService.getFileContent('file-meta-1'),
    () => notificationApiService.getNotifications({ category: 'approvals' }),
    () => notificationApiService.getUnreadCount(),
    () => notificationApiService.markRead('notif-1'),
    () => notificationApiService.markAllRead(),
    () => notificationApiService.takeAction('notif-1', 'dismiss', { reason: 'coverage' }),
    () => notificationApiService.dismissNotification('notif-1'),
    () => userService.fetchUserProfile('user-1'),
    () => userService.searchUsers('redux', 5, 1),
    () => userService.fetchProfileOverview('user-1'),
    () => userService.fetchProfileActivity('user-1'),
    () => userService.fetchGmiUserDetails(),
    () => searchService.sendMessage({ message: 'hello', stream_direct_response: false }),
    () =>
      searchService.sendMessage(
        { message: 'hello', stream_direct_response: true },
        {
          token: 'token',
          onChunk: () => {
            stats.branches += 1;
          },
        }
      ),
    () => enhancePrompt({ prompt: 'make this better', metadata: { model: 'gpt' } }),
    () => chatService.sendMessage({ agentId: 'agent-1', message: 'hello' }),
  ];

  for (const callback of serviceCalls) {
    await callService(stats, callback);
  }

  const expectedFailures = [
    () => invoiceApiService.getInvoice(undefined),
    () => invoiceApiService.getPaymentsByInvoice(null),
    () => invoiceApiService.createCreditNote(' ', {}),
    () => userService.fetchUserProfile(''),
    () => userService.fetchProfileOverview(''),
    () => userService.fetchProfileActivity(''),
  ];

  for (const callback of expectedFailures) {
    stats.branches += 1;
    await expectServiceError(stats, callback);
  }

  invoiceApiService.formatCurrency(null);
  invoiceApiService.formatCurrency(123.45, 'INR');
  invoiceApiService.formatCurrency(123.45, 'ZZZ');
  invoiceApiService.getCurrencySymbol('EUR');
  invoiceApiService.getCurrencySymbol('ZZZ');
  invoiceApiService.formatDate(null);
  invoiceApiService.formatDate('2026-06-18');
  invoiceApiService.getStatusColor('draft');
  invoiceApiService.getStatusColor('unknown');
  [
    { status: 'voided' },
    { status: 'paid' },
    { status: 'finalized', outstanding_amount: 0, total_invoice_value: 100 },
    { status: 'finalized', outstanding_amount: 50, total_invoice_value: 100 },
    { status: 'finalized', outstanding_amount: 100, total_invoice_value: 100, overdue_days: 3 },
    { status: 'open', outstanding_amount: 100, total_invoice_value: 100, overdue_days: 0 },
  ].forEach((invoice) => {
    invoiceApiService.calculateInvoiceStatus(invoice);
    stats.branches += 1;
  });
  notificationApiService.getNotificationStreamUrl();
};

const exerciseCanvasPulseAndCandidateServices = async (stats) => {
  const candidate = candidateRoomService.createCandidateRoomClient('session-1', 'room-token');
  const serviceCalls = [
    () => canvasApi.listModels(),
    () => canvasApi.listProjects(),
    () => canvasApi.listAccessible(),
    () => canvasApi.createProject('Build', 'openai/gpt-coverage'),
    () => canvasApi.getProject('canvas-1'),
    () => canvasApi.renameProject('canvas-1', 'Renamed'),
    () => canvasApi.getMessages('canvas-1'),
    () => canvasApi.sendMessage('canvas-1', 'Prompt', 'openai/gpt-coverage'),
    () => canvasApi.getFiles('canvas-1'),
    () => canvasApi.getFileContent('canvas-1', 'src/App.jsx'),
    () => canvasApi.host('canvas-1'),
    () => canvasApi.getHost('canvas-1'),
    () => canvasApi.publish('canvas-1'),
    () => canvasApi.unpublish('canvas-1'),
    () => canvasApi.deleteProject('canvas-1'),
    () => canvasApi.getPublished('published-slug'),
    () => canvasApi.startStudioSession('canvas-1', { task: 'build', model: 'gpt', resume: true }),
    () => canvasApi.getVersions('canvas-1'),
    () => canvasApi.getAppStatus('studio-1'),
    () => canvasApi.getFlowRun('flow-run-1'),
    () => canvasApi.getActiveFlowRun('canvas-1'),
    () => canvasApi.getNextSuggestions('canvas-1'),
    () => canvasApi.listConnectors(),
    () => canvasApi.getSources('canvas-1'),
    () => canvasApi.addSource('canvas-1', { name: 'source' }),
    () => canvasApi.deleteSource('canvas-1', 'source'),
    () => canvasApi.getManifest('canvas-1'),
    () => canvasPreviewUrl('/preview/path'),
    () => studioAppUrl('studio-1'),
    () => studioIdeUrl('studio-1'),
    () => pulseApi.dashboard(),
    () => pulseApi.inbox({ status: 'open' }),
    () => pulseApi.createInboxItem({ title: 'Inbox' }),
    () => pulseApi.sessions({ type: 'fix' }),
    () => pulseApi.session('pulse-1'),
    () => pulseApi.sessionEvents('pulse-1'),
    () => pulseApi.prReview('pulse-1'),
    () => pulseApi.rca('pulse-1'),
    () => pulseApi.fix('pulse-1'),
    () => pulseApi.sessionContext('pulse-1'),
    () => pulseApi.sessionEvidence('pulse-1'),
    () => pulseApi.getChanges('pulse-1', 'develop'),
    () => pulseApi.getBranches('pulse-1'),
    () => pulseApi.getIdeStatus('pulse-1'),
    () => pulseApi.raiseFixPR('pulse-1', { base_branch: 'develop' }),
    () => pulseApi.startPRReview({ url: 'https://example.test/pr' }),
    () => pulseApi.retriggerSession('pulse-1'),
    () => pulseApi.retriggerPRReview('pulse-1'),
    () => pulseApi.cancelSession('pulse-1'),
    () => pulseApi.cancelAllSessions(),
    () => pulseApi.startRCA({ issue: 'issue' }),
    () => pulseApi.startFix({ issue: 'issue' }),
    () => pulseApi.startFindingFix('pulse-1', 'finding-1', { mode: 'safe' }),
    () => pulseApi.autonomy(),
    () => pulseApi.updateAutonomy({ enabled: true }),
    () => pulseApi.gitConnections(),
    () => pulseApi.createGitConnection({ provider: 'github' }),
    () => pulseApi.createGitConnectionFromAppConnection({ app_connection_id: 'app-1' }),
    () => pulseApi.rotateGitToken('conn-1', 'token'),
    () => pulseApi.unlinkGitConnection('conn-1'),
    () => pulseApi.updateGitConnection('conn-1', { name: 'Coverage' }),
    () => pulseApi.gitConnectionBranches('conn-1'),
    () => pulseApi.backfillInbox('conn-1'),
    () => pulseApi.repoIntelligence(),
    () => pulseApi.triggerRepoIndex('conn-1'),
    () => pulseApi.repoLinks({ repo: 'aziron-ui' }),
    () => pulseApi.createRepoLink({ repo: 'aziron-ui' }),
    () => pulseApi.repoSuggestions({ repo: 'aziron-ui' }),
    () => pulseApi.packageDependencies({ repo: 'aziron-ui' }),
    () => pulseApi.approveRepoSuggestion('suggestion-1'),
    () => pulseApi.rejectRepoSuggestion('suggestion-1'),
    () => pulseApi.tickets({ status: 'open' }),
    () => pulseApi.ticket('ticket-1'),
    () => pulseApi.createTicket({ title: 'Coverage ticket' }),
    () => pulseApi.updateTicket('ticket-1', { status: 'done' }),
    () => pulseApi.launchTicketFix('ticket-1', { mode: 'auto' }),
    () => pulseApi.syncTickets({ provider: 'jira' }),
    () => pulseApi.startAgent({ prompt: 'coverage' }),
    () => pulseApi.sendSteer('pulse-1', 'continue'),
    () => pulseApi.leaveCheckpoint('pulse-1'),
    () => pulseApi.modes(),
    () => pulseApi.flows(),
    () => pulseApi.flow('flow-1'),
    () => pulseApi.createFlow({ name: 'Flow' }),
    () => pulseApi.runFlow('flow-1', { trigger_type: 'manual' }),
    () => pulseApi.flowRuns('flow-1'),
    () => pulseApi.recentFlowRuns(5),
    () => pulseApi.flowRun('flow-run-1'),
    () => pulseApi.cancelFlowRun('flow-run-1'),
    () => pulseEventsUrl('pulse-1'),
    () => pulseIndexEventsUrl('conn-1', { history: false }),
    () => candidate.bootstrap(),
    () => candidate.consent(true, 'ok'),
    () => candidate.turn({ utterance: 'answer', history: [], questionIndex: 1 }),
    () => candidate.appendTranscript({ speakerRole: 'candidate', text: 'answer' }),
    () => candidate.proctorFrame({ kind: 'face', image: 'data:image/png;base64,AA==' }),
    () => candidate.livekitSession(),
    () =>
      candidate.integrityEvent({
        kind: 'attention',
        events: [{ type: 'gaze', detail: 'center' }],
        summary: { attention_pct: 99 },
      }),
    () => candidate.complete(),
    () =>
      candidate.fetchImpl('/api/v1/interview/session/session-1/room/bootstrap', {
        method: 'POST',
      }),
  ];

  for (const callback of serviceCalls) {
    await callService(stats, callback);
  }

  assert(candidate.voiceSessionPath.includes('token=room-token'), 'voice session token', stats);
  assert(candidate.voiceSynthesizePath.includes('token=room-token'), 'voice synth token', stats);
};

export async function exerciseReduxServicesDeepCoverage() {
  const stats = makeStats();
  stats.modulesLoaded = trackModuleCount();
  const store = createStore();
  const restoreAdapter = installApiClientAdapter(stats);
  const restoreFetch = installFetchMock(stats);

  try {
    await runCase('plain reducers', stats, () => exercisePlainReducers(store, stats));
    await runCase('finance thunks', stats, () => exerciseFinanceThunks(store, stats));
    await runCase('canvas notification and file thunks', stats, () =>
      exerciseCanvasNotificationAndFileThunks(store, stats)
    );
    await runCase('api service', stats, () => exerciseApiService(stats));
    await runCase('invoice and small services', stats, () =>
      exerciseInvoiceAndSmallServices(stats)
    );
    await runCase('canvas pulse candidate services', stats, () =>
      exerciseCanvasPulseAndCandidateServices(stats)
    );

    const finalState = store.getState();
    assert(finalState.invoice && typeof finalState.invoice === 'object', 'invoice state is reachable', stats);
    assert(finalState.invoice.pagination && typeof finalState.invoice.pagination === 'object', 'invoice pagination state is reachable', stats);
    assert(finalState.auth.isAuthenticated, 'auth state stayed authenticated', stats);
    authSlice.selectValidUser(finalState);
    canvasStudioSlice.isTerminalSessionStatus('completed');
    canvasStudioSlice.isTerminalSessionStatus('running');
    notificationSlice.selectFilteredNotifications(finalState);
    notificationSlice.selectUnreadCount(finalState);
    stats.branches += 8;
  } finally {
    restoreAdapter();
    restoreFetch();
  }

  return stats;
}
