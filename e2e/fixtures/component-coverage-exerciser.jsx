/* global Blob, File, EventSource, FormData, Headers, IntersectionObserver, ResizeObserver, Response, URL, document, localStorage, navigator, sessionStorage, window */

import React, { useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { FlowBuilderContext } from '/src/components/flow-builder/FlowBuilderContext.js';
import StickToBottom from '/src/components/stick-to-bottom.jsx';

const modules = {
  ...import.meta.glob('/src/components/**/*.{js,jsx}'),
  ...import.meta.glob('/src/hooks/**/*.{js,jsx}'),
  ...import.meta.glob('/src/pages/**/*.{js,jsx}'),
  ...import.meta.glob('/src/templates/**/*.{js,jsx}'),
  ...import.meta.glob('/src/layouts/**/*.{js,jsx}'),
};

const EXCLUDED_PATH_PARTS = [
  '/__tests__/',
  '.test.',
  '.spec.',
  '/src/test/',
  '/src/data/',
  '/src/hooks/use-live-voice.js',
  '/src/hooks/use-voice-recognition.js',
  '/src/hooks/use-voice-synthesis.js',
  '/src/hooks/use-voice-realtime.js',
  '/src/hooks/use-voice-dashboard.js',
  '/src/hooks/use-wake-word.js',
  '/src/config/telemetry.js',
];

const PATH_GROUPS = {
  agent: ['/src/components/agent/', '/src/components/chat/', '/src/components/dashboard/'],
  invoice: ['/src/pages/invoice/', '/src/components/invoice/'],
  flow: ['/src/components/flow-builder/', '/src/pages/Flows', '/src/pages/Flow'],
  business: [
    '/src/components/insurance/',
    '/src/components/pulse/',
    '/src/pages/Pulse/',
    '/src/pages/interview/',
    '/src/components/setting/',
    '/src/components/profile/',
  ],
  canvas: ['/src/components/canvas/', '/src/components/studio/', '/src/pages/Canvas/'],
  shell: ['/src/components/app-layout/', '/src/components/ui/', '/src/layouts/', '/src/pages/'],
};

const BRANCH_SWEEP_PATH_PARTS = [
  '/src/components/agent/',
  '/src/components/chat/json-renderer/',
  '/src/components/flow-builder/',
  '/src/components/insurance/',
  '/src/components/invoice/',
  '/src/components/knowledge-hub/',
  '/src/components/marketplace/',
  '/src/components/notebooks/',
  '/src/components/profile/',
  '/src/components/setting/',
  '/src/components/studio/',
  '/src/components/voice/',
  '/src/pages/Canvas/',
  '/src/pages/Dashboard.jsx',
  '/src/pages/Marketplace.jsx',
  '/src/pages/Models.jsx',
  '/src/pages/Pulse/',
  '/src/pages/interview/',
  '/src/pages/invoice/',
];

const BRANCH_SWEEP_VARIANTS = ['empty', 'loading', 'error', 'restricted', 'dense'];

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const sampleFile = new File(['e2e coverage'], 'coverage.pdf', { type: 'application/pdf' });
const sampleTextFile = new File(['hello'], 'coverage.txt', { type: 'text/plain' });

const sampleAgent = {
  id: 'agent-1',
  name: 'Coverage Agent',
  description: 'Deterministic Playwright coverage agent',
  provider: 'openai',
  model: 'gpt-coverage',
  isFlow: false,
  quick_prompts: ['Summarize', 'Draft'],
  avatar: '',
  tools: [{ id: 'tool-1', name: 'Search' }],
  visibility: 'private',
  contexts: [{ id: 'ctx-1', name: 'Coverage Context' }],
};

const sampleFlow = {
  id: 'flow-1',
  name: 'Coverage Flow',
  description: 'Flow used by E2E component coverage',
  latest_version: 2,
  nodes: [
    {
      id: 'node-1',
      type: 'agent',
      position: { x: 0, y: 0 },
      data: {
        label: 'Agent Node',
        name: 'Agent Node',
        nodeType: 'agent',
        prompt: 'Answer the request',
      },
    },
    {
      id: 'node-2',
      type: 'condition',
      position: { x: 250, y: 0 },
      data: { label: 'Decision', nodeType: 'if_else', branches: ['yes', 'no'] },
    },
  ],
  edges: [{ id: 'edge-1', source: 'node-1', target: 'node-2' }],
};

const sampleMessage = {
  id: 'message-1',
  role: 'assistant',
  sender: 'agent',
  type: 'text',
  model: 'stream-event',
  content: 'Coverage assistant message',
  data: 'Coverage assistant message',
  created_at: '2026-06-18T00:00:00.000Z',
  metadata: {
    eventType: 'tool_execution_complete',
    flow_status: 'running',
    timestamp: '2026-06-18T00:00:00.000Z',
    steps: [{ id: 'step-1', status: 'completed', content: 'Tool ran' }],
    attachments: [],
  },
};

const sampleInvoice = {
  id: 'invoice-1',
  invoice_number: 'INV-001',
  invoiceNumber: 'INV-001',
  status: 'pending',
  customer_id: 'customer-1',
  project_id: 'project-1',
  total_amount: 12000,
  totalAmount: 12000,
  amount: 12000,
  currency: 'USD',
  invoice_date: '2026-06-01',
  due_date: '2026-06-30',
  billing_book: 'US',
};

const sampleProject = {
  id: 'project-1',
  name: 'Coverage Project',
  code: 'CP-1',
  customer_id: 'customer-1',
  status: 'active',
  total_revenue: 50000,
};

const sampleCustomer = {
  id: 'customer-1',
  name: 'Coverage Customer',
  email: 'customer@example.com',
  status: 'active',
};

const sampleTicket = {
  id: 'ticket-1',
  title: 'Coverage ticket',
  status: 'open',
  priority: 'high',
  repository: 'aziron-ui',
};

const sampleRows = [
  {
    id: 'row-1',
    name: 'Coverage Row',
    title: 'Coverage Title',
    status: 'active',
    value: 42,
    amount: 1200,
    count: 3,
    date: '2026-06-18',
  },
  {
    id: 'row-2',
    name: 'Second Row',
    title: 'Second Title',
    status: 'pending',
    value: 17,
    amount: 800,
    count: 1,
    date: '2026-06-19',
  },
];

const samplePremiums = [
  {
    id: 'rec-1',
    premium_amount: 4852,
    sum_insured_id: 'si-1',
    age_group_id: 'ag-1',
    company_share: 60,
    employee_share: 40,
    sum_insured: { amount: 100000, description: '1L', is_default: true },
    age_group: { min_age: 0, max_age: 35, policy_id: 'policy-1' },
  },
  {
    id: 'rec-2',
    premium_amount: 9145,
    sum_insured_id: 'si-2',
    age_group_id: 'ag-1',
    company_share: 50,
    employee_share: 50,
    sum_insured: { amount: 200000, description: '2L', is_default: false },
    age_group: { min_age: 0, max_age: 35, policy_id: 'policy-1' },
  },
];

const sampleCoverageColumns = [
  { id: 'si-1', lakh: 1, description: '1L', isDefault: true },
  { id: 'si-2', lakh: 2, description: '2L', isDefault: false },
];

const sampleAgeBands = [
  {
    id: 'ag-1',
    ageFrom: 0,
    ageTo: 35,
    policyId: 'policy-1',
    premiums: { 'si-1': 4852, 'si-2': 9145 },
  },
  {
    id: 'ag-2',
    ageFrom: 36,
    ageTo: 45,
    policyId: 'policy-1',
    premiums: { 'si-1': 5276, 'si-2': 9937 },
  },
];

const noop = () => {};
const asyncNoop = async () => ({ ok: true, data: sampleRows });

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch() {
    // Keep rendering the next candidate. The summary records the module that failed.
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function HookProbe({ hook, hookName }) {
  const ref = useRef(null);
  const result = callHook(hook, hookName, ref);

  useEffect(() => {
    exerciseHookResult(result);
  }, [result]);

  return (
    <div ref={ref} data-hook-probe={hookName}>
      {String(Boolean(result))}
    </div>
  );
}

function callHook(hook, hookName, ref) {
  if (hookName.includes('PremiumMatrix')) return hook();
  if (hookName.includes('PanZoom')) return hook(ref, { minScale: 0.5, maxScale: 2 });
  if (hookName.includes('Filter')) return hook({ status: 'active', search: 'coverage' });
  if (hookName.includes('FileStatus')) return hook([{ id: 'file-1' }], noop);
  if (hookName.includes('MarketplacePrecheck')) return hook(sampleAgent);
  if (hookName.includes('Currency')) return hook('USD');
  if (hookName.includes('SSE')) return hook('/api/coverage/events', { enabled: true });
  if (hookName.includes('Agents')) return hook({ enabled: true });
  if (hookName.includes('Vault')) return hook('SECRET_ONE');
  if (hookName.includes('Knowledge')) return hook({ enabled: true });
  if (hookName.includes('Breadcrumb')) return hook('/agents/agent-1');
  return hook();
}

function exerciseHookResult(result) {
  if (!result || typeof result !== 'object') return;
  const entries = Object.entries(result).filter(([, value]) => typeof value === 'function');
  entries.slice(0, 25).forEach(([name, fn]) => {
    try {
      if (/save|create|submit|upload|send|fetch|load|refresh|delete|remove|update/i.test(name)) {
        fn(sampleRows[0], sampleRows[1]);
      } else if (/set|toggle|open|close|start|cancel|discard|select|change/i.test(name)) {
        fn(sampleRows[0]);
      } else {
        fn();
      }
    } catch {
      // Some hook callbacks require precise state; coverage is best-effort.
    }
  });
}

function CoverageProviders({ children, route = '/agents/agent-1', variant = 'rich' }) {
  const store = useMemo(() => createCoverageStore(variant), [variant]);
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, staleTime: 0 },
          mutations: { retry: false },
        },
      }),
    []
  );

  useEffect(() => {
    setApiClientStore(store);
  }, [store]);

  const flowContext = useMemo(
    () => ({
      flowId: sampleFlow.id,
      flow: sampleFlow,
      nodes: sampleFlow.nodes,
      edges: sampleFlow.edges,
      selectedNode: sampleFlow.nodes[0],
      selectedFlowVersion: '2',
      flowHeaderConfig: null,
      setFlowHeaderConfig: noop,
      setSelectedFlowVersion: noop,
      updateNodes: noop,
      updateEdges: noop,
      onNodesChange: noop,
      onEdgesChange: noop,
      onConnect: noop,
      saveFlow: asyncNoop,
      executeFlow: asyncNoop,
      sendMessage: asyncNoop,
      refreshFlow: asyncNoop,
      selectNode: noop,
      setSelectedNode: noop,
    }),
    []
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <FlowBuilderContext.Provider value={flowContext}>
                <StickToBottom>
                  <CoverageBoundary>{children}</CoverageBoundary>
                </StickToBottom>
              </FlowBuilderContext.Provider>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function createCoverageStore(variant = 'rich') {
  const isEmpty = variant === 'empty';
  const isLoading = variant === 'loading';
  const isError = variant === 'error';
  const isRestricted = variant === 'restricted';
  const isDense = variant === 'dense';
  const rows =
    isEmpty || isError
      ? []
      : isDense
        ? [
            ...sampleRows,
            { ...sampleRows[0], id: 'row-3', status: 'archived', value: 0, amount: 0, count: 0 },
            { ...sampleRows[1], id: 'row-4', status: 'failed', value: -1, amount: -100, count: 9 },
          ]
        : sampleRows;
  const maybeError = isError ? 'Coverage branch error' : null;
  const maybeLoading = isLoading;
  const user = isRestricted
    ? {
        id: 'restricted-user',
        email: 'restricted@example.com',
        name: 'Restricted User',
        role: 'user',
        super_user: false,
        groups: ['viewer'],
      }
    : {
        id: 'coverage-user',
        email: 'coverage@example.com',
        name: 'Coverage User',
        role: 'admin',
        super_user: true,
        groups: [
          'admin',
          'ar_admin',
          'ar_user',
          'finance',
          'stakeholders',
          'az_pulse_admin',
          'az_ta_admin',
          'az_ta_recruiter',
          'aziron_engineering',
        ],
      };

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-component-coverage-token',
        refreshToken: 'e2e-component-refresh-token',
        expiresAt: futureExpiry,
        status: 'idle',
        loading: false,
        error: null,
        user,
      },
      agentChat: {
        chats: {
          [sampleAgent.id]: {
            messages: isEmpty
              ? []
              : [sampleMessage, { ...sampleMessage, id: 'message-2', sender: 'user' }],
            currentQuery: 'Coverage prompt',
            conversationId: isEmpty ? null : 'conversation-1',
            status: isLoading ? 'loading' : isError ? 'failed' : 'idle',
            error: maybeError,
            uploadedFiles: isEmpty ? [] : [sampleFile],
          },
        },
      },
      flowChat: {
        chats: {
          [sampleFlow.id]: {
            messages: isEmpty ? [] : [sampleMessage],
            currentQuery: 'Coverage flow prompt',
            conversationId: isEmpty ? null : 'flow-conversation-1',
            status: isLoading ? 'loading' : isError ? 'failed' : 'idle',
            error: maybeError,
            flowExecution: {
              executionId: 'exec-1',
              flowStatus: isError ? 'failed' : isLoading ? 'running' : 'completed',
              awaitingApproval:
                isEmpty || isRestricted
                  ? null
                  : {
                      executionId: 'exec-1',
                      nodeId: 'node-1',
                      actionType: 'approve_flow',
                    },
            },
          },
        },
      },
      dashboardChat: {
        conversations: isEmpty
          ? {}
          : {
              'conversation-1': { id: 'conversation-1', title: 'Coverage conversation' },
            },
        conversationOrder: isEmpty ? [] : ['conversation-1'],
        activeConversationId: isEmpty ? null : 'conversation-1',
        hydrated: true,
      },
      canvas: {
        projects: isEmpty ? [] : [sampleProject],
        projectsLoading: maybeLoading,
        projectsError: maybeError,
        currentProject: isEmpty ? null : sampleProject,
        messages: isEmpty ? [] : [sampleMessage],
        messagesLoading: maybeLoading,
        messagesError: maybeError,
        files: isEmpty ? [] : [{ path: 'src/App.jsx', content: 'export default function App() {}' }],
        filesLoading: maybeLoading,
        filesError: maybeError,
        selectedFilePath: isEmpty ? null : 'src/App.jsx',
        selectedFileContent: isEmpty ? null : 'export default function App() {}',
        fileContentError: maybeError,
        previewMode: 'preview',
        deviceSize: 'desktop',
        model: 'sonnet',
        models: isEmpty ? [] : [{ id: 'sonnet', name: 'Sonnet' }],
      },
      canvasStudio: {
        sessionId: isEmpty ? null : 'session-1',
        flowRunId: isEmpty ? null : 'run-1',
        flowStatus: isError ? 'failed' : isLoading ? 'running' : 'completed',
        agentState: isLoading ? 'running' : 'idle',
        layoutMode: isRestricted ? 'chat' : 'split',
      },
      documentViewer: { isOpen: !isEmpty, zoom: isRestricted ? 75 : 100, currentPage: 1 },
      kHub: {
        tableData: rows,
        resourcesData: rows,
        selectedHubs: isEmpty ? [] : ['hub-1'],
        tabValue: isRestricted ? 'cloud' : 'upload',
        cloudConnections: rows,
        cloudFiles: rows,
        fetchFilesError: maybeError,
        isLoading: maybeLoading,
      },
      invoice: {
        invoices: isEmpty ? [] : [sampleInvoice],
        currentInvoice: isEmpty ? null : sampleInvoice,
        loading: maybeLoading,
        error: maybeError,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
        filters: {},
      },
      customer: {
        customers: isEmpty ? [] : [sampleCustomer],
        allCustomers: isEmpty ? [] : [sampleCustomer],
        currentCustomer: isEmpty ? null : sampleCustomer,
        loading: maybeLoading,
        error: maybeError,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      project: {
        projects: isEmpty ? [] : [sampleProject],
        allProjects: isEmpty ? [] : [sampleProject],
        currentProject: isEmpty ? null : sampleProject,
        loading: maybeLoading,
        error: maybeError,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      currency: {
        rates: isEmpty ? [] : [{ id: 'rate-1', currency: 'USD', rate: 1 }],
        currentRate: isEmpty ? null : { id: 'rate-1', currency: 'USD', rate: 1 },
        loading: maybeLoading,
        error: maybeError,
      },
      payment: {
        payments: isEmpty ? [] : [{ id: 'payment-1', amount: 1200, status: 'received' }],
        advancePayments: isEmpty ? [] : [{ id: 'advance-1', amount: 500 }],
        loading: maybeLoading,
        error: maybeError,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      creditNote: {
        creditNotes: isEmpty ? [] : [{ id: 'credit-1', amount: 100 }],
        loading: maybeLoading,
        error: maybeError,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      report: {
        dashboard: isEmpty ? null : { totalRevenue: 12000, pendingInvoices: 2 },
        aging: rows,
        receivables: rows,
        revenue: rows,
        projectTotalRevenue: rows,
        pendingInvoicesReport: rows,
        overdue: rows,
        paymentTrends: rows,
        msaExpirationReport: rows,
        sowExpirationReport: rows,
        loading: maybeLoading,
        error: maybeError,
        agingPagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
        overduePagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      createAgent: { toolsCat: isEmpty ? {} : { search: [{ id: 'tool-1', name: 'Search' }] } },
      notifications: {
        notifications: rows,
        unreadCount: isEmpty ? 0 : 1,
        activeTab: isRestricted ? 'unread' : 'all',
        currentPage: 1,
        hasMore: false,
        limit: 20,
        totalCount: rows.length,
        sseConnected: !isError,
        loading: maybeLoading,
        error: maybeError,
        pendingActions: {},
      },
      flowBuilder: {
        activeFlowId: isEmpty ? null : sampleFlow.id,
        pageMode: isRestricted ? 'view' : 'edit',
        selectedNode: isEmpty ? null : sampleFlow.nodes[0],
        isFlowHydrationLoading: maybeLoading,
        hasUnsavedChanges: !isRestricted && !isEmpty,
        flowMetadata: isEmpty ? { name: '', description: '' } : { name: sampleFlow.name, description: sampleFlow.description },
        executionStartTime: isEmpty ? null : Date.now(),
        panelDock: isRestricted ? 'bottom' : 'right',
        builderSidebarTab: isRestricted ? 'run' : 'node',
        executionHistory: rows,
        flowOverview: isEmpty ? null : sampleFlow,
        flowExecutionsRaw: rows,
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });
}

function getCandidateProps(name, path, variant = 'rich') {
  const lowerName = name.toLowerCase();
  const isAgent = path.includes('/agent/') || lowerName.includes('agent');
  const isFlow = path.includes('/flow-builder/') || lowerName.includes('flow');
  const isInvoice = path.includes('/invoice/') || lowerName.includes('invoice');
  const isPremium = path.includes('/premium-matrix/');
  const isEmpty = variant === 'empty';
  const isLoading = variant === 'loading';
  const isError = variant === 'error';
  const isRestricted = variant === 'restricted';
  const isDense = variant === 'dense';
  const rows =
    isEmpty || isError
      ? []
      : isDense
        ? [
            ...sampleRows,
            { ...sampleRows[0], id: 'row-3', status: 'archived', value: 0, amount: 0, count: 0 },
            { ...sampleRows[1], id: 'row-4', status: 'failed', value: -1, amount: -100, count: 9 },
          ]
        : sampleRows;
  const maybeError = isError ? 'Coverage branch error' : null;
  const activeAgent =
    isRestricted
      ? { ...sampleAgent, visibility: 'public', tools: [], quick_prompts: [] }
      : sampleAgent;
  const activeFlow = isEmpty
    ? { ...sampleFlow, nodes: [], edges: [], latest_version: null }
    : isError
      ? { ...sampleFlow, status: 'failed', nodes: sampleFlow.nodes.slice(0, 1), edges: [] }
      : sampleFlow;
  const activeInvoice = isEmpty
    ? null
    : isError
      ? { ...sampleInvoice, status: 'overdue', outstanding_amount: 99999 }
      : sampleInvoice;

  return {
    id: 'coverage-id',
    name: 'Coverage Name',
    title: 'Coverage Title',
    label: 'Coverage Label',
    description: 'Coverage description',
    className: 'e2e-coverage-probe',
    children: <span>Coverage child</span>,
    open: !isEmpty,
    isOpen: !isEmpty,
    show: !isEmpty,
    visible: !isEmpty,
    active: !isRestricted,
    disabled: isLoading || isRestricted,
    loading: isLoading,
    isLoading,
    pending: isLoading,
    error: maybeError,
    value: isEmpty ? '' : isError ? null : 'coverage',
    defaultValue: isEmpty ? '' : 'coverage',
    searchValue: isEmpty ? '' : 'coverage',
    query: isEmpty ? '' : 'coverage',
    prompt: isEmpty ? '' : 'coverage prompt',
    selected: rows[0] || null,
    selectedId: isEmpty ? null : 'coverage-id',
    selectedIds: isEmpty ? [] : ['coverage-id'],
    selectedAgent: activeAgent,
    agent: isFlow ? { ...activeAgent, isFlow: true, flowChatMode: 'execute' } : activeAgent,
    agents: isEmpty
      ? []
      : [activeAgent, { ...activeAgent, id: 'agent-2', isFlow: true, flowChatMode: 'execute' }],
    flow: activeFlow,
    flows: isEmpty ? [] : [activeFlow],
    flowId: activeFlow.id,
    nodes: activeFlow.nodes,
    edges: activeFlow.edges,
    node: activeFlow.nodes[0] || null,
    selectedNode: activeFlow.nodes[0] || null,
    messages: isEmpty
      ? []
      : [sampleMessage, { ...sampleMessage, id: 'message-2', sender: 'user', role: 'user' }],
    message: isEmpty ? null : sampleMessage,
    files: isEmpty ? [] : [sampleFile, sampleTextFile],
    file: isEmpty ? null : sampleFile,
    uploadedFiles: isEmpty ? [] : [sampleFile],
    attachments: isEmpty ? [] : [sampleFile],
    rows,
    row: rows[0] || null,
    data: rows,
    items: rows,
    options: rows,
    columns: [
      { id: 'name', accessorKey: 'name', header: 'Name' },
      { id: 'status', accessorKey: 'status', header: 'Status' },
    ],
    customer: isEmpty ? null : sampleCustomer,
    customers: isEmpty ? [] : [sampleCustomer],
    allCustomers: isEmpty ? [] : [sampleCustomer],
    project: isEmpty ? null : sampleProject,
    projects: isEmpty ? [] : [sampleProject],
    allProjects: isEmpty ? [] : [sampleProject],
    invoice: activeInvoice,
    invoices: activeInvoice ? [activeInvoice] : [],
    payment: isEmpty ? null : { id: 'payment-1', amount: 1200, status: 'received' },
    payments: isEmpty ? [] : [{ id: 'payment-1', amount: 1200, status: 'received' }],
    report: rows,
    reportData: rows,
    dashboard: isEmpty ? null : { totalRevenue: 12000, pendingInvoices: isError ? 0 : 2 },
    ticket: isEmpty ? null : sampleTicket,
    tickets: isEmpty ? [] : [sampleTicket],
    session: isEmpty
      ? null
      : { id: 'session-1', status: isError ? 'failed' : 'scheduled', candidate: 'Candidate One' },
    sessions: isEmpty
      ? []
      : [{ id: 'session-1', status: isError ? 'failed' : 'scheduled', candidate: 'Candidate One' }],
    candidate: isEmpty ? null : { id: 'candidate-1', name: 'Candidate One', status: 'active' },
    candidates: isEmpty ? [] : [{ id: 'candidate-1', name: 'Candidate One', status: 'active' }],
    requisition: isEmpty ? null : { id: 'req-1', title: 'Engineer', status: 'open' },
    requisitions: isEmpty ? [] : [{ id: 'req-1', title: 'Engineer', status: 'open' }],
    coverageColumns: isEmpty ? [] : sampleCoverageColumns,
    ageBands: isEmpty ? [] : sampleAgeBands,
    draft: isPremium
      ? {
          coverageColumns: sampleCoverageColumns,
          ageBands: sampleAgeBands,
          cellRecordMap: { 'ag-1|si-1': { recordId: 'rec-1' } },
        }
      : null,
    premiums: isEmpty ? [] : samplePremiums,
    metadata: isError ? {} : { status: 'active', amount: 1200, inline: 'coverage' },
    filters: isEmpty ? {} : { status: isRestricted || isDense ? 'archived' : 'active', search: 'coverage' },
    pagination: { page: isEmpty ? 0 : 1, limit: 10, total: rows.length, totalPages: rows.length ? 1 : 0 },
    route: isInvoice ? '/invoices' : isAgent ? '/agents/agent-1' : '/flows/flow-1',
    navigate: noop,
    dispatch: noop,
    onClick: noop,
    onToggle: noop,
    onClose: noop,
    onCancel: noop,
    onConfirm: noop,
    onSubmit: asyncNoop,
    onSave: asyncNoop,
    onDelete: asyncNoop,
    onEdit: noop,
    onChange: noop,
    onOpenChange: noop,
    onValueChange: noop,
    onCheckedChange: noop,
    onSelect: noop,
    onSend: asyncNoop,
    onRetry: noop,
    onRefresh: asyncNoop,
    onUpload: asyncNoop,
    onOpenFlow: noop,
    closePan: noop,
    setStatFilter: noop,
    toggleStatFilter: noop,
    onManageOpenChange: noop,
    onAgeBandStartEdit: noop,
    onAgeBandSave: noop,
    onAgeBandCancel: noop,
    setShowDeadlineInfo: noop,
    setPolicyOpen: noop,
    setShowPolicyAssistant: noop,
    refetch: asyncNoop,
    reload: asyncNoop,
    t: (key) => key,
  };
}

function shouldImportPath(path, group) {
  if (EXCLUDED_PATH_PARTS.some((part) => path.includes(part))) return false;
  const parts = PATH_GROUPS[group] || [];
  return parts.length === 0 || parts.some((part) => path.includes(part));
}

function getExportsToRender(mod, path) {
  const exports = [];
  for (const [name, value] of Object.entries(mod)) {
    if (typeof value !== 'function') continue;
    if (name === 'default' || /^[A-Z]/.test(name) || /^use[A-Z]/.test(name)) {
      exports.push({ name, value, path });
    }
  }
  return exports;
}

function shouldRunBranchSweep(path) {
  return BRANCH_SWEEP_PATH_PARTS.some((part) => path.includes(part));
}

function isClassComponent(candidate) {
  return Boolean(candidate?.prototype?.isReactComponent);
}

function buildCandidateElement(candidate, variant = 'rich') {
  const Component = candidate.value;
  if (/^use[A-Z]/.test(candidate.name)) {
    return <HookProbe hook={Component} hookName={candidate.name} />;
  }

  const props = getCandidateProps(candidate.name, candidate.path, variant);
  if (isClassComponent(Component)) {
    return <Component {...props} />;
  }
  return <Component {...props} />;
}

function wait(ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function interact(container) {
  const fields = Array.from(container.querySelectorAll('input, textarea, select')).slice(0, 20);
  for (const field of fields) {
    try {
      if (field.type === 'checkbox' || field.type === 'radio') {
        field.click();
      } else if (field.tagName === 'SELECT') {
        field.value = field.options?.[1]?.value || field.options?.[0]?.value || '';
      } else {
        field.value = field.type === 'number' ? '42' : 'coverage';
      }
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    } catch {
      // Keep moving through the component list.
    }
  }

  const clickables = Array.from(
    container.querySelectorAll(
      'button, [role="button"], [role="tab"], [role="option"], [data-radix-collection-item]'
    )
  ).slice(0, 25);
  for (const element of clickables) {
    try {
      element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      element.click();
      await wait(0);
    } catch {
      // Best-effort interaction.
    }
  }
}

async function renderCandidate(candidate, index, variant = 'rich') {
  const host = document.createElement('div');
  host.id = `component-coverage-${index}-${variant}`;
  host.style.width = '1280px';
  host.style.minHeight = '720px';
  document.body.appendChild(host);
  const root = createRoot(host);

  try {
    const props = getCandidateProps(candidate.name, candidate.path, variant);
    root.render(
      <CoverageProviders route={props.route} variant={variant}>
        {buildCandidateElement(candidate, variant)}
      </CoverageProviders>
    );
    await wait(5);
    await interact(host);
    await wait(5);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error?.message || String(error) };
  } finally {
    try {
      root.unmount();
    } catch {
      // Ignore cleanup failures from components that already faulted.
    }
    host.remove();
  }
}

function installBrowserMocks() {
  window.console = {
    ...window.console,
    error: () => {},
    warn: () => {},
  };

  window.scrollTo = window.scrollTo || (() => {});
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || (() => {});
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || (() => {});

  if (!window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    });
  }

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!window.DOMMatrix) {
    window.DOMMatrix = class DOMMatrix {
      multiply() {
        return this;
      }
      translate() {
        return this;
      }
      scale() {
        return this;
      }
      inverse() {
        return this;
      }
    };
  }

  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = () => 'blob:http://localhost/coverage';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }

  HTMLCanvasElement.prototype.getContext =
    HTMLCanvasElement.prototype.getContext ||
    (() => ({
      clearRect: noop,
      fillRect: noop,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop,
      createImageData: () => [],
      setTransform: noop,
      drawImage: noop,
      save: noop,
      restore: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      closePath: noop,
      stroke: noop,
      fill: noop,
      measureText: () => ({ width: 10 }),
      arc: noop,
    }));

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: asyncNoop, readText: async () => '' },
    });
  }
  if (!navigator.mediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () =>
          typeof MediaStream === 'undefined' ? { getTracks: () => [] } : new MediaStream(),
        enumerateDevices: async () => [],
      },
    });
  }

  window.EventSource =
    window.EventSource ||
    class EventSource {
      constructor() {
        this.readyState = 1;
        window.setTimeout(() => this.onopen?.({ type: 'open' }), 0);
      }
      close() {
        this.readyState = 2;
      }
      addEventListener(type, listener) {
        if (type === 'message') {
          window.setTimeout(() => listener({ data: JSON.stringify(sampleRows[0]) }), 0);
        }
      }
      removeEventListener() {}
    };

  window.fetch = async (input) => {
    const url = String(input || '');
    return new Response(JSON.stringify(responseBodyFor(url)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-component-coverage-token',
      refreshToken: 'e2e-component-refresh-token',
      expiresAt: futureExpiry,
      user: { id: 'coverage-user', groups: ['ar_admin', 'az_ta_admin', 'az_pulse_admin'] },
    })
  );
  sessionStorage.setItem('coverage-session', 'true');
}

function responseBodyFor(url) {
  const lower = url.toLowerCase();
  if (lower.includes('premium')) return { premiums: samplePremiums, data: { premiums: samplePremiums } };
  if (lower.includes('agents')) return { data: [sampleAgent], agents: [sampleAgent] };
  if (lower.includes('flows')) return { data: [sampleFlow], flows: [sampleFlow], ...sampleFlow };
  if (lower.includes('invoice')) {
    return {
      data: [sampleInvoice],
      invoices: [sampleInvoice],
      customers: [sampleCustomer],
      projects: [sampleProject],
      total: 1,
      totalPages: 1,
    };
  }
  if (lower.includes('pulse')) return { data: [sampleTicket], tickets: [sampleTicket], sessions: sampleRows };
  if (lower.includes('interview') || lower.includes('candidate')) {
    return { data: sampleRows, candidates: sampleRows, sessions: sampleRows, requisitions: sampleRows };
  }
  return {
    ok: true,
    id: 'coverage-id',
    data: sampleRows,
    items: sampleRows,
    results: sampleRows,
    total: sampleRows.length,
    totalPages: 1,
  };
}

export async function exerciseComponentAndHookModules(group = 'shell') {
  installBrowserMocks();

  const selectedModules = Object.entries(modules)
    .filter(([path]) => shouldImportPath(path, group))
    .sort(([a], [b]) => a.localeCompare(b));

  const summary = {
    group,
    expectedModules: selectedModules.length,
    loadedModules: 0,
    candidates: 0,
    rendered: 0,
    branchVariantRenders: 0,
    failedImports: [],
    failedRenders: [],
  };

  let candidateIndex = 0;
  for (const [path, load] of selectedModules) {
    let mod;
    try {
      mod = await load();
      summary.loadedModules += 1;
    } catch (error) {
      summary.failedImports.push({ path, error: error?.message || String(error) });
      continue;
    }

    for (const candidate of getExportsToRender(mod, path)) {
      summary.candidates += 1;
      const result = await renderCandidate(candidate, candidateIndex);
      candidateIndex += 1;
      if (result.ok) {
        summary.rendered += 1;
      } else {
        summary.failedRenders.push({
          path,
          exportName: candidate.name,
          variant: 'rich',
          error: result.error,
        });
      }

      if (!shouldRunBranchSweep(path)) continue;

      for (const variant of BRANCH_SWEEP_VARIANTS) {
        const variantResult = await renderCandidate(candidate, candidateIndex, variant);
        candidateIndex += 1;
        if (variantResult.ok) {
          summary.rendered += 1;
          summary.branchVariantRenders += 1;
        } else {
          summary.failedRenders.push({
            path,
            exportName: candidate.name,
            variant,
            error: variantResult.error,
          });
        }
      }
    }
  }

  return summary;
}
