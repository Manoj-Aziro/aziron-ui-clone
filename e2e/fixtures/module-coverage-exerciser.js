/* global AbortController, Blob, File, FormData, ReadableStream, Response, TextEncoder, localStorage, sessionStorage, window */

const modules = {
  ...import.meta.glob('/src/redux/**/*.js'),
  ...import.meta.glob('/src/services/**/*.js'),
  ...import.meta.glob('/src/utils/**/*.js'),
  ...import.meta.glob('/src/lib/**/*.js'),
  ...import.meta.glob('/src/components/flow-builder/**/*.js'),
  ...import.meta.glob('/src/components/insurance/configration/premium-matrix/**/*.js'),
  ...import.meta.glob('/src/components/invoice/reports/**/*.{js,jsx}'),
};

const EXCLUDED_PATH_PARTS = [
  '/__tests__/',
  '.test.',
  '.spec.',
  '/src/lib/apiClient.js',
  '/src/lib/interviewApiClient.js',
  '/src/lib/pwa-idb.js',
  '/src/utils/generators/document-pdf-generator.js',
];

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const sampleFile = new File(['hello from e2e coverage'], 'coverage-sample.txt', {
  type: 'text/plain',
});
const samplePdf = new File(['%PDF-1.4'], 'coverage.pdf', { type: 'application/pdf' });

const sampleMessage = {
  id: 'message-1',
  role: 'assistant',
  type: 'text',
  content: 'Coverage response',
  model: 'coverage-model',
  created_at: '2026-06-18T00:00:00.000Z',
  metadata: {
    content: 'Coverage metadata',
    message: 'Coverage metadata message',
    flow_status: 'running',
  },
};

const sampleFlowEvent = {
  type: 'event',
  execution_id: 'exec-1',
  event_type: 'node_completed',
  status: { flow_status: 'running' },
  event: {
    type: 'node_completed',
    node_id: 'node-1',
    node_name: 'Coverage node',
    node_type: 'agent',
    output: JSON.stringify({ answer: 42 }),
    input_request: {
      node_id: 'node-input',
      prompt: 'Approve?',
      action_type: 'approve_flow',
    },
  },
  message: {
    content: 'Flow event content',
    metadata: { error_code: null },
    show_in_conversation: true,
  },
};

const samplePayload = {
  id: 'id-1',
  key: 'KEY_ONE',
  name: 'Coverage Name',
  label: 'Coverage Label',
  title: 'Coverage Title',
  description: 'Coverage description',
  value: 'coverage-value',
  status: 'active',
  type: 'agent',
  agentId: 'agent-1',
  agent_id: 'agent-1',
  flowId: 'flow-1',
  flow_id: 'flow-1',
  executionId: 'exec-1',
  execution_id: 'exec-1',
  nodeId: 'node-1',
  node_id: 'node-1',
  conversationId: 'conversation-1',
  conversation_id: 'conversation-1',
  projectId: 'project-1',
  project_id: 'project-1',
  customerId: 'customer-1',
  invoiceId: 'invoice-1',
  paymentId: 'payment-1',
  databaseId: 'database-1',
  notebookId: 'notebook-1',
  sessionId: 'session-1',
  actionType: 'approve_flow',
  inputValue: 'approve',
  message: 'Coverage prompt',
  query: 'Coverage query',
  prompt: 'Coverage prompt',
  content: 'Coverage content',
  response: sampleMessage,
  event: sampleFlowEvent,
  notification: sampleFlowEvent,
  file: sampleFile,
  files: [sampleFile, samplePdf],
  fileMetadataIds: ['file-meta-1'],
  fileIds: ['file-1'],
  fileAttachments: [sampleFile],
  vaultKeys: [{ key: 'SECRET_ONE', value: 'secret' }],
  agent: {
    id: 'agent-1',
    name: 'Coverage Agent',
    isFlow: false,
    flowChatMode: 'chat',
    flowVersion: '1',
  },
  flow: {
    id: 'flow-1',
    name: 'Coverage Flow',
    nodes: [],
    edges: [],
  },
  invoice: {
    id: 'invoice-1',
    status: 'draft',
    dueDate: '2026-06-18',
    totalAmount: 120,
    currency: 'USD',
  },
  params: { page: 1, limit: 25, search: 'coverage' },
  pagination: { page: 2, limit: 25, total: 50, totalPages: 2 },
  items: [{ id: 'item-1', name: 'Item One' }],
  data: [{ id: 'row-1', value: 1 }],
};

const sampleState = {
  auth: {
    token: 'e2e-coverage-token',
    refreshToken: 'e2e-coverage-refresh',
    expiresAt: futureExpiry,
    user: {
      id: 'user-1',
      email: 'coverage@aziron.local',
      role: 'admin',
      groups: ['ar_admin', 'az_ta_admin', 'az_pulse_admin'],
      super_user: true,
    },
  },
  chat: {
    agentChats: {
      'agent-1': {
        messages: [sampleMessage],
        currentQuery: '',
        status: 'idle',
        conversationId: 'conversation-1',
        flowExecution: {
          executionId: 'exec-1',
          awaitingApproval: {
            executionId: 'exec-1',
            nodeId: 'node-1',
            actionType: 'approve_flow',
          },
        },
      },
    },
  },
  agentChat: {
    chats: {
      'agent-1': {
        messages: [sampleMessage],
        currentQuery: '',
        status: 'idle',
        conversationId: 'conversation-1',
      },
    },
  },
  flowChat: {
    chats: {
      'flow-1': {
        messages: [sampleMessage],
        currentQuery: '',
        status: 'idle',
        flowExecution: {
          executionId: 'exec-1',
          awaitingApproval: {
            executionId: 'exec-1',
            nodeId: 'node-1',
            actionType: 'approve_flow',
          },
        },
      },
    },
  },
  flowBuilder: {
    activeFlowId: 'flow-1',
    pageMode: 'edit',
    selectedNode: { id: 'node-1', type: 'agent' },
    flowMetadata: { name: 'Coverage Flow', description: 'Coverage' },
    panelDock: 'right',
    builderSidebarTab: 'node',
    executionHistory: [],
  },
  notifications: {
    notifications: [
      { id: 'n1', type: 'approval', read: false, actionType: 'approve_flow', title: 'Approve' },
      { id: 'n2', type: 'security', read: true, title: 'Security' },
    ],
    activeTab: 'all',
    unreadCount: 1,
    totalCount: 2,
    sseConnected: true,
    loading: false,
    error: null,
    pendingActions: {},
  },
  invoice: { invoices: [samplePayload.invoice], currentInvoice: samplePayload.invoice },
  customer: { customers: [samplePayload], allCustomers: [samplePayload] },
  project: { projects: [samplePayload], allProjects: [samplePayload] },
  payment: { payments: [samplePayload], advancePayments: [samplePayload] },
  report: { dashboard: samplePayload, loading: false, error: null },
  canvas: { projects: [samplePayload], currentProject: samplePayload },
  canvasStudio: { sessionId: 'session-1', flowRunId: 'run-1', layoutMode: 'split' },
  kHub: { tableData: [samplePayload], resourcesData: [samplePayload], selectedHubs: ['hub-1'] },
  documentViewer: { isOpen: true, zoom: 100, currentPage: 1 },
};

const candidatePayloads = [
  undefined,
  null,
  true,
  false,
  0,
  1,
  'coverage',
  'agent-1',
  [],
  [samplePayload],
  samplePayload,
  { ...samplePayload, status: 'draft' },
  { ...samplePayload, status: 'completed' },
  { ...samplePayload, status: 'failed' },
  { ...samplePayload, actionType: 'reject_flow', inputValue: 'reject' },
  sampleMessage,
  sampleFlowEvent,
  samplePayload.invoice,
  sampleFile,
  [sampleFile, samplePdf],
];

const candidateArgSets = [
  [],
  [undefined],
  [null],
  ['coverage'],
  ['agent-1'],
  ['agent-1', samplePayload],
  ['agent-1', sampleMessage],
  ['agent-1', [sampleFile, samplePdf]],
  ['flow-1', samplePayload],
  ['exec-1', 'node-1'],
  [samplePayload],
  [[samplePayload]],
  [samplePayload, samplePayload],
  [sampleState],
  [samplePayload.invoice],
  [120, 'USD'],
  ['2026-06-18'],
  [sampleFile],
  [new FormData()],
];

const streamPayloads = [
  {
    type: 'event',
    execution_id: 'exec-1',
    event: {
      type: 'node_started',
      node_id: 'node-1',
      node_name: 'Coverage node',
      node_type: 'agent',
    },
    status: { flow_status: 'running' },
  },
  sampleFlowEvent,
  {
    type: 'notification',
    execution_id: 'exec-1',
    event: {
      type: 'input_required',
      node_id: 'node-1',
      priority: 'high',
      input_request: { prompt: 'Approve?', action_type: 'approve_flow' },
    },
    message: { content: 'Approve this flow', show_in_conversation: true },
  },
  {
    type: 'event',
    execution_id: 'exec-1',
    event: { type: 'flow_completed', node_id: 'node-1' },
    status: { flow_status: 'completed' },
  },
];

const streamText = `${streamPayloads
  .map((payload) => `data: ${JSON.stringify(payload)}\n\n`)
  .join('')}data: [DONE]\n\n`;

function isEligibleModulePath(file) {
  return !EXCLUDED_PATH_PARTS.some((part) => file.includes(part));
}

function isLikelyComponent(name) {
  return /^[A-Z]/.test(name || '');
}

function isLikelyHook(name) {
  return /^use[A-Z0-9_]/.test(name || '');
}

function clone(value) {
  if (value == null) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function makeResponseBody(url = '') {
  const lower = String(url).toLowerCase();
  if (lower.includes('models')) return { models: [{ id: 'model-1', name: 'Coverage Model' }] };
  if (lower.includes('agents')) return { agents: [samplePayload.agent], data: [samplePayload.agent] };
  if (lower.includes('flows')) return { flows: [samplePayload.flow], data: [samplePayload.flow] };
  if (lower.includes('notebooks')) {
    return {
      notebooks: [{ id: 'notebook-1', name: 'coverage.py', type: 'python' }],
      runs: [{ id: 'run-1', status: 'success' }],
      content: 'print("coverage")',
      data: [{ id: 'notebook-1' }],
    };
  }
  if (lower.includes('invoice') || lower.includes('/ar/')) {
    return {
      invoices: [samplePayload.invoice],
      customers: [samplePayload],
      projects: [samplePayload],
      payments: [samplePayload],
      dashboard: samplePayload,
      data: [samplePayload],
      total: 1,
      totalPages: 1,
    };
  }
  if (lower.includes('pulse')) {
    return {
      sessions: [samplePayload],
      tickets: [samplePayload],
      runs: [samplePayload],
      events: streamPayloads,
      data: [samplePayload],
    };
  }
  return {
    ok: true,
    id: 'id-1',
    data: [samplePayload],
    items: [samplePayload],
    results: [samplePayload],
    total: 1,
    totalPages: 1,
    files: [{ file_metadata_id: 'file-meta-1', file_name: 'coverage.txt', status: 'uploaded' }],
  };
}

function streamResponse() {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(streamText));
        controller.close();
      },
    }),
    {
      status: 200,
      statusText: 'OK',
      headers: { 'Content-Type': 'text/event-stream' },
    }
  );
}

function installBrowserMocks() {
  const authState = {
    token: 'e2e-coverage-token',
    refreshToken: 'e2e-coverage-refresh',
    expiresAt: futureExpiry,
    user: sampleState.auth.user,
  };

  localStorage.setItem('aziron-auth', JSON.stringify(authState));
  sessionStorage.setItem('aziron-coverage', 'true');

  window.open = window.open || (() => null);
  window.scrollTo = window.scrollTo || (() => {});
  window.matchMedia =
    window.matchMedia ||
    (() => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
  window.ResizeObserver =
    window.ResizeObserver ||
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  window.IntersectionObserver =
    window.IntersectionObserver ||
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  window.URL.createObjectURL = window.URL.createObjectURL || (() => 'blob:coverage');
  window.URL.revokeObjectURL = window.URL.revokeObjectURL || (() => {});
  window.fetch = async (input, init = {}) => {
    const url = String(input?.url || input || '');
    const wantsStream =
      url.includes('/stream') ||
      url.includes('/events') ||
      String(init.headers?.Accept || init.headers?.accept || '').includes('text/event-stream');
    if (wantsStream) return streamResponse();
    return new Response(JSON.stringify(makeResponseBody(url)), {
      status: 200,
      statusText: 'OK',
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

async function withTimeout(value, timeoutMs = 350) {
  return Promise.race([
    Promise.resolve(value).then(
      () => ({ settled: true }),
      (error) => ({ settled: true, error })
    ),
    new Promise((resolve) => {
      window.setTimeout(() => resolve({ settled: false }), timeoutMs);
    }),
  ]);
}

function fakeStore() {
  const actions = [];
  const getState = () => clone(sampleState);
  const dispatch = (action) => {
    actions.push(action);
    if (typeof action === 'function') {
      return action(dispatch, getState, undefined);
    }
    return action;
  };
  return { actions, dispatch, getState, subscribe: () => () => {} };
}

async function configureApiClient() {
  try {
    const apiClientModule = await import('/src/lib/apiClient.js');
    apiClientModule.setApiClientStore?.(fakeStore());
  } catch {
    // The exerciser can still cover fetch-only modules if apiClient cannot load.
  }
}

function reducerActionsFromModule(mod) {
  const actions = [];
  for (const [name, value] of Object.entries(mod)) {
    if (typeof value === 'function' && typeof value.type === 'string') {
      for (const payload of candidatePayloads) {
        try {
          actions.push(value(payload));
        } catch {
          // Some action creators are prepare callbacks with strict input requirements.
        }
      }
    }

    if (typeof value === 'function' && value.typePrefix) {
      for (const payload of candidatePayloads.slice(0, 8)) {
        try {
          actions.push(value.pending?.('req-1', payload));
          actions.push(value.fulfilled?.(samplePayload, 'req-1', payload));
          actions.push(value.rejected?.(new Error('coverage failure'), 'req-1', payload));
        } catch {
          // Keep exercising the remaining action creators.
        }
      }
    }
  }
  return actions.filter(Boolean);
}

async function exerciseThunkCreator(name, thunkCreator, stats) {
  if (typeof thunkCreator !== 'function' || !thunkCreator.typePrefix) return;
  const store = fakeStore();
  for (const payload of candidatePayloads.slice(0, 6)) {
    try {
      const thunk = thunkCreator(payload);
      if (typeof thunk === 'function') {
        const result = thunk(store.dispatch, store.getState, undefined);
        await withTimeout(result, 450);
        stats.thunks += 1;
      }
    } catch (error) {
      stats.errors.push(`${name}: ${error?.message || String(error)}`);
    }
  }
}

async function exerciseReducerModule(file, mod, stats) {
  if (typeof mod.default !== 'function') return;
  let state;
  try {
    state = mod.default(undefined, { type: '@@coverage/INIT' });
    stats.reducers += 1;
  } catch (error) {
    stats.errors.push(`${file}: reducer init ${error?.message || String(error)}`);
    return;
  }

  for (const action of reducerActionsFromModule(mod)) {
    try {
      state = mod.default(clone(state), action);
      stats.reducerActions += 1;
    } catch {
      // Bad payloads are expected; the next representative action may still be useful.
    }
  }

  for (const [name, value] of Object.entries(mod)) {
    await exerciseThunkCreator(`${file}:${name}`, value, stats);
  }
}

async function exerciseFunction(name, fn, stats) {
  if (
    typeof fn !== 'function' ||
    isLikelyComponent(name) ||
    isLikelyHook(name) ||
    name === 'default'
  ) {
    return;
  }

  for (const args of candidateArgSets) {
    try {
      const result = fn(...args);
      if (typeof result === 'function') {
        await withTimeout(result(fakeStore().dispatch, fakeStore().getState, undefined), 350);
      } else {
        await withTimeout(result, 350);
      }
      stats.functions += 1;
    } catch (error) {
      stats.errors.push(`${name}: ${error?.message || String(error)}`);
    }
  }
}

async function exerciseObjectExports(label, objectValue, stats) {
  if (!objectValue || typeof objectValue !== 'object') return;
  for (const [name, value] of Object.entries(objectValue)) {
    if (typeof value === 'function') {
      await exerciseFunction(`${label}.${name}`, value.bind(objectValue), stats);
    }
  }
}

async function exerciseModule(file, loader, stats) {
  let mod;
  try {
    mod = await loader();
    stats.loaded += 1;
  } catch (error) {
    stats.failedImports.push(`${file}: ${error?.message || String(error)}`);
    return;
  }

  if (file.includes('/redux/slices/')) {
    await exerciseReducerModule(file, mod, stats);
  }

  for (const [name, value] of Object.entries(mod)) {
    if (typeof value === 'function') {
      if (value.typePrefix) {
        await exerciseThunkCreator(`${file}:${name}`, value, stats);
      } else {
        await exerciseFunction(`${file}:${name}`, value, stats);
      }
    } else if (value && typeof value === 'object') {
      await exerciseObjectExports(`${file}:${name}`, value, stats);
    }
  }

  if (mod.default && typeof mod.default === 'object') {
    await exerciseObjectExports(`${file}:default`, mod.default, stats);
  }
}

export async function exerciseStateServiceAndUtilityModules() {
  installBrowserMocks();
  await configureApiClient();

  const stats = {
    expected: 0,
    loaded: 0,
    reducers: 0,
    reducerActions: 0,
    thunks: 0,
    functions: 0,
    failedImports: [],
    errors: [],
  };

  const entries = Object.entries(modules)
    .filter(([file]) => isEligibleModulePath(file))
    .sort(([left], [right]) => left.localeCompare(right));

  stats.expected = entries.length;

  for (const [file, loader] of entries) {
    await exerciseModule(file, loader, stats);
  }

  stats.errors = stats.errors.slice(0, 50);
  stats.failedImports = stats.failedImports.slice(0, 25);
  return stats;
}
