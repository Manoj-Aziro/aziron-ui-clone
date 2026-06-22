/* global Blob, DataTransfer, Event, EventSource, File, HTMLCanvasElement, HTMLVideoElement, MediaStream, MouseEvent, ResizeObserver, Response, URL, document, localStorage, navigator, sessionStorage, window */

import React, { Suspense, useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import StickToBottom from '/src/components/stick-to-bottom.jsx';

import PulseFlowRunDetail from '/src/pages/Pulse/PulseFlowRunDetail.jsx';
import PulseFlows from '/src/pages/Pulse/PulseFlows.jsx';
import SessionLiveMonitor from '/src/pages/interview/SessionLiveMonitor.jsx';
import InterviewAudit from '/src/pages/interview/InterviewAudit.jsx';
import CandidateRoom from '/src/pages/interview/CandidateRoom.jsx';
import FlowMetricsPanel from '/src/components/pulse/FlowMetricsPanel.jsx';
import PulsePipelineStepper, {
  deriveLoopArcs,
  derivePipelineState,
  FLOW_PIPELINE,
} from '/src/components/pulse/PulsePipelineStepper.jsx';
import PulseRcaContextAudit from '/src/components/pulse/PulseRcaContextAudit.jsx';
import StageEventsLoader from '/src/components/pulse/StageEventsLoader.jsx';
import { PromptEnhanceButton } from '/src/components/chat/PromptEnhanceButton.jsx';
import { buildInterviewIcs, downloadIcs } from '/src/pages/interview/inviteIcs.js';
import DocumentViewer from '/src/components/document/DocumentViewer.jsx';
import KnowledgeHubInitial from '/src/components/knowledge-hub/KnowledgeHub.jsx';
import KHubResources from '/src/components/knowledge-hub/KHubResources.jsx';

const modules = {
  ...import.meta.glob('/src/components/knowledge-hub/**/*.{js,jsx}'),
  ...import.meta.glob('/src/components/document/**/*.{js,jsx}'),
  ...import.meta.glob('/src/components/pulse/**/*.{js,jsx}'),
  ...import.meta.glob('/src/pages/Pulse/**/*.{js,jsx}'),
  ...import.meta.glob('/src/components/notebooks/**/*.{js,jsx}'),
  ...import.meta.glob('/src/components/canvas/**/*.{js,jsx}'),
  ...import.meta.glob('/src/pages/interview/**/*.{js,jsx}'),
  ...import.meta.glob('/src/components/chat/**/*.{js,jsx}'),
};

const EXCLUDED_PATH_PARTS = [
  '/__tests__/',
  '.test.',
  '.spec.',
  '/src/components/chat/renderers/README',
  '/src/pages/interview/cvDownload.js',
];

const GROUP_PATHS = {
  'pulse-flow': [
    '/src/components/pulse/',
    '/src/pages/Pulse/',
    '/src/lib/pulse',
    '/src/lib/pulseTimeline',
  ],
  'interview-live': ['/src/pages/interview/'],
  'knowledge-document': ['/src/components/knowledge-hub/', '/src/components/document/'],
  'notebook-canvas-chat': [
    '/src/components/notebooks/',
    '/src/components/canvas/',
    '/src/components/chat/',
  ],
};

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const samplePdf = new File(['%PDF-1.4 coverage'], 'coverage.pdf', { type: 'application/pdf' });
const sampleCsv = new File(['name,value\nCoverage,42'], 'coverage.csv', { type: 'text/csv' });
const samplePng = new File(['image'], 'coverage.png', { type: 'image/png' });
const transparentPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=';

const noop = () => {};
const asyncNoop = async () => ({ ok: true });

const sampleRows = [
  {
    id: 'row-1',
    name: 'Coverage Row',
    title: 'Coverage title',
    status: 'active',
    value: 42,
    amount: 1200,
    created_at: '2026-06-18T09:00:00.000Z',
  },
  {
    id: 'row-2',
    name: 'Second Row',
    title: 'Second title',
    status: 'pending',
    value: 17,
    amount: 800,
    created_at: '2026-06-18T10:00:00.000Z',
  },
];

const samplePulseEvents = [
  {
    id: 'event-index-ready',
    event_type: 'code_index.ready',
    title: 'Code index ready',
    message: 'Graph, lexical, and semantic signals are available.',
    status: 'success',
    occurred_at: '2026-06-18T09:00:00.000Z',
    metadata: {
      index_mode: 'fresh',
      timings: {
        git_s: 1.2,
        reuse_s: 0.2,
        scan_s: 4.4,
        save_s: 0.8,
        lexical_s: 1.1,
        total_s: 7.7,
      },
      files: [{ path: 'src/pages/Pulse/PulseFlowRunDetail.jsx' }],
    },
  },
  {
    id: 'event-plan',
    event_type: 'agent.thought',
    title: 'Plan accepted',
    message: 'Read the failing route, inspect dependencies, and patch the UI.',
    status: 'success',
    occurred_at: '2026-06-18T09:01:00.000Z',
  },
  {
    id: 'event-command',
    event_type: 'tool.command',
    title: 'Command ran',
    message: 'npm run test:e2e:coverage',
    status: 'success',
    occurred_at: '2026-06-18T09:02:00.000Z',
  },
  {
    id: 'event-warning',
    event_type: 'code_index.timeout',
    title: 'Index fallback',
    message: 'Semantic embedding continued in the background.',
    status: 'warning',
    occurred_at: '2026-06-18T09:03:00.000Z',
  },
];

const sampleStages = [
  {
    id: 'stage-rca-1',
    node_id: 'rca',
    mode: 'rca',
    session_id: 'session-rca',
    status: 'completed',
    attempt: 1,
    started_at: '2026-06-18T09:00:00.000Z',
    finished_at: '2026-06-18T09:02:00.000Z',
  },
  {
    id: 'stage-architect-1',
    node_id: 'architect',
    mode: 'architect',
    session_id: 'session-architect',
    status: 'completed',
    attempt: 1,
    started_at: '2026-06-18T09:02:00.000Z',
    finished_at: '2026-06-18T09:04:00.000Z',
  },
  {
    id: 'stage-coder-1',
    node_id: 'coder',
    mode: 'coder',
    session_id: 'session-coder-1',
    status: 'completed',
    attempt: 1,
    started_at: '2026-06-18T09:04:00.000Z',
    finished_at: '2026-06-18T09:08:00.000Z',
  },
  {
    id: 'stage-qa-1',
    node_id: 'qa',
    mode: 'qa',
    session_id: 'session-qa',
    status: 'failed',
    attempt: 1,
    started_at: '2026-06-18T09:08:00.000Z',
    finished_at: '2026-06-18T09:09:00.000Z',
  },
  {
    id: 'stage-coder-2',
    node_id: 'coder',
    mode: 'coder',
    session_id: 'session-coder-2',
    status: 'running',
    attempt: 2,
    started_at: '2026-06-18T09:10:00.000Z',
  },
];

const sampleFlow = {
  id: 'flow-coverage',
  name: 'Coverage Auto-Fix',
  description: 'Deterministic product-area coverage flow',
  repo_full_name: 'MsysTechnologiesllc/aziron-ui',
  created_at: '2026-06-18T09:00:00.000Z',
  graph: {
    nodes: [
      { id: 'rca', mode: 'rca' },
      { id: 'architect', mode: 'architect' },
      { id: 'coder', mode: 'coder' },
      { id: 'qa', mode: 'qa' },
      { id: 'reviewer', mode: 'reviewer' },
    ],
  },
};

const sampleCanvasSpec = {
  title: 'Coverage Analytics',
  filters: [
    {
      id: 'region-filter',
      type: 'segmented',
      title: 'Region',
      config: { field: 'region', values: ['AMER', 'EMEA'] },
    },
  ],
  widgets: [
    {
      id: 'kpi-revenue',
      type: 'stat',
      title: 'Revenue',
      span: 1,
      data: [{ value: 124500, delta: 8.5 }],
      config: { valueKey: 'value', deltaKey: 'delta', unit: '$' },
    },
    {
      id: 'trend',
      type: 'line',
      title: 'Weekly trend',
      span: 2,
      data: [
        { week: 'W1', revenue: 120, margin: 40 },
        { week: 'W2', revenue: 160, margin: 52 },
        { week: 'W3', revenue: 190, margin: 66 },
      ],
      config: { xKey: 'week', yKeys: ['revenue', 'margin'] },
    },
    {
      id: 'heat',
      type: 'heatmap',
      title: 'Risk heatmap',
      span: 1,
      data: [
        { x: 'AMER', y: 'High', value: 5 },
        { x: 'EMEA', y: 'Medium', value: 3 },
      ],
      config: { xKey: 'x', yKey: 'y', valueKey: 'value' },
    },
    {
      id: 'table',
      type: 'datatable',
      title: 'Rows',
      span: 2,
      data: sampleRows,
      config: { columns: ['name', 'status', 'value'] },
    },
  ],
};

const sampleNotebookPanels = [
  {
    type: 'metric_group',
    title: 'Model quality',
    metrics: {
      Accuracy: { value: 0.94, unit: '', highlight: true },
      Latency: { value: 42, unit: 'ms' },
    },
  },
  {
    type: 'table',
    title: 'Predictions',
    columns: [
      { key: 'label', label: 'Label' },
      { key: 'score', label: 'Score' },
    ],
    rows: [
      { label: 'coverage', score: 0.91 },
      { label: 'browser', score: 0.87 },
    ],
  },
  {
    type: 'chart_image',
    title: 'Confusion matrix',
    image_data: transparentPng,
  },
  {
    type: 'rich_output',
    mime: 'text/html',
    data: '<strong>Sanitized coverage output</strong>',
  },
  {
    type: 'text',
    title: 'Notes',
    body: 'Coverage panel rendered from deterministic notebook output.',
  },
];

const convertedDocument = {
  personalInfo: {
    name: 'Coverage Candidate',
    title: 'Frontend Engineer',
    email: 'coverage@example.com',
    phone: '+1 555 0100',
    location: 'Remote',
  },
  summary: 'Builds deterministic UI coverage harnesses with careful browser mocks.',
  experience: [
    {
      company: 'Aziron',
      position: 'Senior Engineer',
      startDate: '2024',
      endDate: 'Present',
      achievements: ['Raised honest E2E coverage', 'Stabilized product workflows'],
    },
  ],
  education: [{ institution: 'Coverage University', degree: 'MS Testing', year: '2020' }],
  skills: ['React', 'Playwright', 'Istanbul', 'Redux'],
};

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch() {
    // Keep the exerciser moving through unrelated product components.
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function CoverageProviders({
  children,
  route = '/',
  routePath = '*',
  bare = false,
}) {
  const store = useMemo(() => createCoverageStore(), []);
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

  const content = routePath ? (
    <Routes>
      <Route path={routePath} element={<CoverageBoundary>{children}</CoverageBoundary>} />
      <Route path="*" element={<CoverageBoundary>{children}</CoverageBoundary>} />
    </Routes>
  ) : (
    <CoverageBoundary>{children}</CoverageBoundary>
  );

  if (bare) {
    return <MemoryRouter initialEntries={[route]}>{content}</MemoryRouter>;
  }

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <StickToBottom>
                <Suspense fallback={<div data-fallback>loading</div>}>{content}</Suspense>
              </StickToBottom>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function createCoverageStore() {
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-product-area-token',
        refreshToken: 'e2e-product-area-refresh',
        expiresAt: futureExpiry,
        status: 'idle',
        loading: false,
        error: null,
        user: {
          id: 'coverage-user',
          email: 'coverage@example.com',
          name: 'Coverage User',
          role: 'admin',
          super_user: true,
          groups: [
            'admin',
            'az_pulse_admin',
            'az_ta_admin',
            'az_ta_recruiter',
            'aziron_engineering',
          ],
        },
      },
      kHub: {
        tableData: [
          {
            id: 'hub-1',
            name: 'Coverage Knowledge Hub',
            provider: 'local',
            collections: ['engineering', 'support'],
            is_owned: true,
            created_at: '2026-06-18T09:00:00.000Z',
          },
        ],
        resourcesData: sampleRows,
        selectedHubs: [{ id: 'hub-1', name: 'Coverage Knowledge Hub' }],
        tabValue: 'upload',
        isModalOpen: false,
        fileStatusMap: {
          'hub-1': [
            { id: 'file-1', name: 'coverage.pdf', status: 'processing' },
            { id: 'file-2', name: 'notes.txt', status: 'completed' },
          ],
        },
        selectionResetToken: 0,
        cloudConnections: sampleRows,
        cloudFiles: sampleRows,
      },
      documentViewer: { isOpen: true, zoom: 110, currentPage: 1 },
      canvas: {
        projects: sampleRows,
        currentProject: sampleRows[0],
        messages: [],
        files: [
          { path: 'src/App.jsx', content: 'export default function App() { return null; }' },
          { path: 'src/components/Kpi.jsx', content: 'export function Kpi() { return 42; }' },
        ],
        selectedFilePath: 'src/App.jsx',
        selectedFileContent: 'export default function App() { return null; }',
        previewMode: 'preview',
        deviceSize: 'desktop',
        model: 'gpt-5',
        models: [{ id: 'gpt-5', name: 'GPT-5' }],
      },
      canvasStudio: {
        sessionId: 'session-coder-2',
        flowRunId: 'run-coverage',
        flowStatus: 'running',
        agentState: 'thinking',
        layoutMode: 'split',
      },
      notifications: {
        notifications: sampleRows,
        unreadCount: 1,
        activeTab: 'all',
        currentPage: 1,
        hasMore: false,
        limit: 20,
        totalCount: 2,
        sseConnected: true,
        loading: false,
        error: null,
        pendingActions: {},
      },
      dashboardChat: {
        conversations: { 'conversation-1': { id: 'conversation-1', title: 'Coverage chat' } },
        conversationOrder: ['conversation-1'],
        activeConversationId: 'conversation-1',
        hydrated: true,
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });
}

function installBrowserMocks() {
  window.console = {
    ...window.console,
    warn: () => {},
    error: () => {},
  };

  window.scrollTo = window.scrollTo || (() => {});
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || (() => {});
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || (() => {});
  HTMLVideoElement.prototype.play = HTMLVideoElement.prototype.play || (() => Promise.resolve());
  HTMLVideoElement.prototype.pause = HTMLVideoElement.prototype.pause || (() => {});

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

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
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

  HTMLCanvasElement.prototype.getContext =
    HTMLCanvasElement.prototype.getContext ||
    (() => ({
      clearRect: noop,
      fillRect: noop,
      drawImage: noop,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop,
      createImageData: () => [],
      setTransform: noop,
      save: noop,
      restore: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      stroke: noop,
      fill: noop,
      arc: noop,
      measureText: () => ({ width: 12 }),
    }));
  HTMLCanvasElement.prototype.toDataURL =
    HTMLCanvasElement.prototype.toDataURL || (() => transparentPng);

  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = () => 'blob:http://localhost/coverage';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }
  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: asyncNoop, readText: async () => 'coverage' },
    });
  }

  const createTrack = (kind = 'video') => {
    const listeners = {};
    return {
      kind,
      enabled: true,
      readyState: 'live',
      stop() {
        this.readyState = 'ended';
        listeners.ended?.forEach((fn) => fn({ type: 'ended' }));
      },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      removeEventListener(type, fn) {
        listeners[type] = (listeners[type] || []).filter((item) => item !== fn);
      },
      getSettings: () => (kind === 'video' ? { displaySurface: 'monitor' } : {}),
    };
  };

  const createStream = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const stream =
      typeof canvas.captureStream === 'function'
        ? canvas.captureStream(1)
        : typeof MediaStream === 'undefined'
          ? null
          : new MediaStream();
    if (stream) return stream;

    const video = createTrack('video');
    const audio = createTrack('audio');
    return {
      getTracks: () => [video, audio],
      getVideoTracks: () => [video],
      getAudioTracks: () => [audio],
    };
  };

  if (!navigator.mediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {},
    });
  }
  navigator.mediaDevices.getUserMedia = async () =>
    typeof MediaStream === 'undefined' ? createStream() : createStream();
  navigator.mediaDevices.getDisplayMedia = async () => createStream();
  navigator.mediaDevices.enumerateDevices = async () => [
    { kind: 'videoinput', label: 'Coverage Camera', deviceId: 'camera-1' },
    { kind: 'audioinput', label: 'Coverage Mic', deviceId: 'mic-1' },
  ];

  window.__candidateLiveKitFactory__ = () => {
    const handlers = {};
    return {
      localParticipant: { publishTrack: asyncNoop },
      on(event, handler) {
        handlers[event] = handler;
        return this;
      },
      async connect() {
        window.setTimeout(() => {
          const payload = new TextEncoder().encode(
            JSON.stringify({
              type: 'transcript',
              role: 'interviewer',
              text: 'Let us start with browser coverage.',
              final: true,
            })
          );
          Object.values(handlers).forEach((handler) => {
            try {
              handler(payload);
            } catch {
              // Ignore handlers for other LiveKit events.
            }
          });
        }, 0);
      },
      disconnect: noop,
    };
  };

  window.EventSource =
    window.EventSource ||
    class EventSource {
      constructor() {
        this.readyState = 1;
        window.setTimeout(() => this.onopen?.({ type: 'open' }), 0);
      }
      addEventListener(type, listener) {
        if (type === 'timeline' || type === 'message') {
          window.setTimeout(
            () => listener({ data: JSON.stringify({ events: samplePulseEvents }) }),
            0
          );
        }
      }
      removeEventListener() {}
      close() {
        this.readyState = 2;
      }
    };

  window.open = () => null;
  if (!document.getElementById('k-h-upload')) {
    const input = document.createElement('input');
    input.id = 'k-h-upload';
    input.type = 'file';
    input.multiple = true;
    input.hidden = true;
    document.body.appendChild(input);
  }
  window.fetch = async (input, init = {}) => {
    const url = String(input || '');
    return new Response(JSON.stringify(responseBodyFor(url, init.method || 'GET')), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-product-area-token',
      refreshToken: 'e2e-product-area-refresh',
      expiresAt: futureExpiry,
      user: {
        id: 'coverage-user',
        groups: ['admin', 'az_pulse_admin', 'az_ta_admin', 'az_ta_recruiter'],
      },
    })
  );
  sessionStorage.setItem('product-area-coverage', 'true');
}

function responseBodyFor(url, method = 'GET') {
  const lower = url.toLowerCase();

  if (lower.includes('enhance') || lower.includes('/search')) {
    return { content: 'Investigate the issue and produce a deterministic fix plan.' };
  }
  if (lower.includes('/pulse/flow-runs/run-coverage/cancel')) return { ok: true };
  if (lower.includes('/pulse/flow-runs/run-coverage')) {
    return {
      run: {
        id: 'run-coverage',
        flow_id: 'flow-coverage',
        title: 'Coverage fix flow',
        status: 'running',
        branch_name: 'codex/e2e-product-coverage',
        trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/42',
        pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/43',
        cycle_count: 1,
        created_at: '2026-06-18T09:00:00.000Z',
        summary: 'RCA found the bug. QA requested changes. Builder is applying a loopback fix.',
      },
      stages: sampleStages,
      memory:
        '## RCA\nVerdict: PASS. Stale flow state reproduced.\n\n## QA\nVerdict: FAIL. Loop back to coder.\n\n## Reviewer\nVerdict: REQUEST_CHANGES. Needs one more check.',
    };
  }
  if (lower.includes('/pulse/flows/flow-coverage/runs')) {
    return { runs: [{ id: 'run-coverage', status: 'running', created_at: '2026-06-18T09:00:00Z' }] };
  }
  if (lower.includes('/pulse/flows/flow-coverage')) return sampleFlow;
  if (lower.includes('/pulse/flows')) {
    return method === 'POST' ? sampleFlow : { flows: [sampleFlow] };
  }
  if (lower.includes('/pulse/git-connections')) {
    return { connections: [{ id: 'conn-1', repo_full_name: 'MsysTechnologiesllc/aziron-ui' }] };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/events')) {
    return { events: samplePulseEvents };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/changes')) {
    return {
      files: [
        { path: 'src/pages/Pulse/PulseFlowRunDetail.jsx', additions: 24, deletions: 7 },
        { path: 'src/components/pulse/PulseFlowTimeline.jsx', additions: 12, deletions: 2 },
      ],
    };
  }
  if (lower.includes('/pulse/sessions/') && lower.includes('/fix')) {
    return { metadata: { workspace: { llm_model: 'gpt-5-codex' } } };
  }
  if (lower.includes('/pulse')) {
    return {
      data: sampleRows,
      sessions: [{ id: 'session-rca', title: 'Coverage session', status: 'running' }],
      tickets: [{ id: 'ticket-1', title: 'Coverage ticket', workflow_status: 'todo' }],
      events: samplePulseEvents,
    };
  }
  if (lower.includes('/interview') && lower.includes('/live-monitor')) {
    return {
      now: '2026-06-18T09:00:00.000Z',
      session: {
        id: 'session-live',
        status: 'running',
        candidate_name: 'Coverage Candidate',
        requisition_title: 'Senior Frontend Engineer',
        interview_type: 'technical',
      },
      manifest: {
        candidate: { name: 'Coverage Candidate' },
        requisition: { title: 'Senior Frontend Engineer' },
        questions: [
          { section: 'React', text: 'Explain Suspense.' },
          { section: 'Testing', text: 'How do you validate coverage?' },
          { section: 'Debugging', text: 'Describe an RCA.' },
        ],
      },
      progress: {
        live: true,
        question_index: 1,
        attention: { attention_pct: 86, glances: 1, pauses: 0 },
      },
      transcript: [
        {
          speaker_role: 'interviewer',
          speaker_name: 'AI Interviewer',
          text: 'Welcome to the coverage interview.',
          created_at: '2026-06-18T09:00:00.000Z',
        },
        {
          speaker_role: 'candidate',
          speaker_name: 'Coverage Candidate',
          text: 'I would start with deterministic browser scenarios.',
          created_at: '2026-06-18T09:01:00.000Z',
        },
      ],
      integrity: [
        {
          kind: 'presence',
          flags: ['looking_away'],
          analysis: { type: 'looking_away', detail: 'Short glance away from screen.' },
          created_at: '2026-06-18T09:00:00.000Z',
        },
      ],
    };
  }
  if (lower.includes('/interview') && lower.includes('/audit')) {
    return {
      data: [
        {
          id: 'audit-1',
          created_at: '2026-06-18T09:00:00.000Z',
          actor_user_id: 'coverage-user',
          action: 'candidate_room.joined',
          resource_type: 'session',
          resource_id: 'session-live',
          metadata: { source: 'e2e' },
        },
      ],
      total: 1,
    };
  }
  if (lower.includes('/room') || lower.includes('/candidate-room')) {
    return {
      consent_status: 'pending',
      resumed: true,
      candidate_name: 'Coverage Candidate',
      requisition_title: 'Senior Frontend Engineer',
      question_count: 3,
      transcript: [{ speaker_role: 'interviewer', text: 'Resume coverage.', created_at: Date.now() }],
      enabled: false,
      ok: true,
      flags: ['looking_away'],
      analysis: { status: 'ok', attention_pct: 72, summary: 'Candidate glanced away.' },
    };
  }
  if (lower.includes('/knowledge') || lower.includes('/vectordb')) {
    return {
      data: [
        {
          id: 'hub-1',
          name: 'Coverage Knowledge Hub',
          provider: 'local',
          collections: ['engineering'],
          is_owned: true,
          created_at: '2026-06-18T09:00:00.000Z',
        },
      ],
      items: sampleRows,
      results: sampleRows,
      total: 1,
    };
  }
  if (lower.includes('/notebooks')) {
    return {
      notebooks: [{ id: 'notebook-1', name: 'coverage.ipynb', status: 'ready' }],
      runs: [{ id: 'run-1', status: 'success' }],
      content: 'print("coverage")',
      data: sampleRows,
    };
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

function shouldImportPath(path, group) {
  if (EXCLUDED_PATH_PARTS.some((part) => path.includes(part))) return false;
  const parts = GROUP_PATHS[group] || [];
  return parts.some((part) => path.includes(part));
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

function getCandidateProps(name, path) {
  const lowerName = name.toLowerCase();
  const isDocument = path.includes('/document/');
  const isNotebook = path.includes('/notebooks/');
  const isCanvas = path.includes('/canvas/');
  const isPulse = path.includes('/pulse/') || path.includes('/Pulse/');
  const isInterview = path.includes('/interview/');
  const isChat = path.includes('/chat/');

  return {
    id: 'coverage-id',
    name: 'Coverage Name',
    title: 'Coverage Title',
    label: 'Coverage Label',
    description: 'Coverage description',
    className: 'e2e-product-area-probe',
    children: <span>Coverage child</span>,
    open: true,
    isOpen: true,
    show: true,
    visible: true,
    disabled: false,
    loading: false,
    isLoading: false,
    error: null,
    value: 'coverage',
    defaultValue: 'coverage',
    query: 'coverage',
    prompt: 'coverage prompt',
    rows: sampleRows,
    row: sampleRows[0],
    data: sampleRows,
    items: sampleRows,
    options: sampleRows,
    files: [samplePdf, sampleCsv, samplePng],
    file: samplePdf,
    originalFile: samplePdf,
    convertedData: convertedDocument,
    documentData: convertedDocument,
    documentType: 'resume',
    documentTemplate: 'professional',
    showOriginal: lowerName.includes('original'),
    Template: DocumentTemplateProbe,
    panels: sampleNotebookPanels,
    panel: sampleNotebookPanels[0],
    run: { id: 'run-1', status: 'success', started_at: '2026-06-18T09:00:00.000Z' },
    runs: [{ id: 'run-1', status: 'success', started_at: '2026-06-18T09:00:00.000Z' }],
    notebook: { id: 'notebook-1', name: 'coverage.ipynb', status: 'ready' },
    notebooks: [{ id: 'notebook-1', name: 'coverage.ipynb', status: 'ready' }],
    cell: {
      id: 'cell-1',
      type: 'code',
      source: 'print("coverage")',
      status: 'success',
      outputs: [{ output_type: 'stream', text: 'coverage\n' }],
    },
    cells: [
      { id: 'cell-1', type: 'markdown', source: '# Coverage' },
      { id: 'cell-2', type: 'code', source: 'print("coverage")', status: 'success' },
    ],
    spec: sampleCanvasSpec,
    widget: sampleCanvasSpec.widgets[0],
    config: { kind: 'inbox', title: 'Coverage Inbox' },
    previewMode: isCanvas ? 'preview' : undefined,
    deviceSize: 'desktop',
    hostStatus: 'live',
    previewUrl: 'https://coverage.invalid/preview',
    publishedUrl: 'https://coverage.invalid/published',
    selectedFilePath: 'src/App.jsx',
    selectedFileContent: 'export default function App() { return null; }',
    stages: sampleStages,
    graphNodes: sampleFlow.graph.nodes,
    events: samplePulseEvents,
    eventsByStage: {
      'session-rca': samplePulseEvents,
      'session-coder-2': samplePulseEvents,
    },
    statsByStage: {
      'session-rca': {
        steps: 4,
        tokensIn: 12000,
        tokensOut: 1800,
        cost: 0.42,
        peakContext: 32000,
        contextWindow: 128000,
        filesRead: ['src/pages/Pulse/PulseFlowRunDetail.jsx'],
      },
      'session-coder-2': {
        steps: 6,
        tokensIn: 21000,
        tokensOut: 3400,
        cost: 0.88,
        peakContext: 42000,
        contextWindow: 128000,
        filesRead: ['src/components/pulse/PulseFlowTimeline.jsx'],
      },
    },
    memory: {
      rca: 'Verdict: PASS. Stale flow state reproduced.',
      qa: 'Verdict: FAIL. Loop back to coder.',
      reviewer: 'Verdict: REQUEST_CHANGES. Needs another pass.',
    },
    totals: { tokensIn: 33000, tokensOut: 5200, cost: 1.3, stages: 2 },
    contextPeak: {
      maxPeak: 42000,
      pctOfWindow: 0.33,
      windowTokens: 128000,
      perStage: [
        { stage: 'rca', peakContext: 32000 },
        { stage: 'coder', peakContext: 42000 },
      ],
    },
    stageModel: 'gpt-5-codex',
    contextBundles: [
      {
        bundle_type: 'rca',
        token_estimate: 6200,
        metadata: {
          naive_token_estimate: 22000,
          packed_spans: 14,
          source_count: 9,
        },
        dependencies: {
          items: [{ name: 'PulseFlowRunDetail', reason: 'route component' }],
          external_package_items: [{ name: 'react-router-dom', reason: 'params' }],
        },
      },
    ],
    message: {
      id: 'message-1',
      role: 'assistant',
      content: 'Coverage assistant message',
      metadata: {
        panels: sampleNotebookPanels,
        flow_status: 'running',
        node_output: { panels: sampleNotebookPanels },
      },
    },
    messages: [
      { id: 'message-1', role: 'assistant', content: 'Coverage assistant message' },
      { id: 'message-2', role: 'user', content: 'Coverage prompt' },
    ],
    getValue: () => 'Improve this coverage prompt',
    getMetadata: () => ({ area: 'product-coverage' }),
    onEnhanced: noop,
    onLoadingChange: noop,
    onEvents: noop,
    onSelect: noop,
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
    onPreviewMode: noop,
    onDeviceSize: noop,
    onHost: asyncNoop,
    onPublish: asyncNoop,
    onSelectFile: noop,
    onStart: asyncNoop,
    route: isPulse
      ? '/pulse/flows/flow-coverage/runs/run-coverage'
      : isInterview
        ? '/interview/sessions/session-live/live'
        : isDocument || isNotebook || isCanvas || isChat
          ? '/coverage'
          : '/',
    routePath: isPulse
      ? '/pulse/flows/:flowId/runs/:runId'
      : isInterview
        ? '/interview/sessions/:id/live'
        : '*',
  };
}

function DocumentTemplateProbe({ data }) {
  const info = data?.personalInfo || {};
  return (
    <article>
      <h1>{info.name || 'Coverage Candidate'}</h1>
      <p>{data?.summary || 'Coverage document summary.'}</p>
      <ul>
        {(data?.skills || ['React', 'Playwright']).map((skill) => (
          <li key={skill}>{skill}</li>
        ))}
      </ul>
    </article>
  );
}

function HookProbe({ hook, hookName }) {
  const result = callHook(hook, hookName);
  useEffect(() => {
    exerciseHookResult(result);
  }, [result]);
  return <div data-hook-probe={hookName}>{String(Boolean(result))}</div>;
}

function callHook(hook, hookName) {
  if (hookName.includes('Candidate')) return hook({ active: false });
  if (hookName.includes('Image')) return hook(transparentPng);
  if (hookName.includes('Filter')) return hook({ status: 'active', search: 'coverage' });
  if (hookName.includes('ClickOutside')) return hook(noop);
  return hook();
}

function exerciseHookResult(result) {
  if (!result || typeof result !== 'object') return;
  Object.entries(result)
    .filter(([, value]) => typeof value === 'function')
    .slice(0, 20)
    .forEach(([, fn]) => {
      try {
        fn(sampleRows[0]);
      } catch {
        // Some hook callbacks need precise state.
      }
    });
}

function buildCandidateElement(candidate) {
  if (/^use[A-Z]/.test(candidate.name)) {
    return <HookProbe hook={candidate.value} hookName={candidate.name} />;
  }
  const Component = candidate.value;
  return <Component {...getCandidateProps(candidate.name, candidate.path)} />;
}

function wait(ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function interact(container) {
  const fields = Array.from(container.querySelectorAll('input, textarea, select')).slice(0, 30);
  for (const field of fields) {
    try {
      if (field.type === 'file') {
        const dt = new DataTransfer();
        dt.items.add(samplePdf);
        Object.defineProperty(field, 'files', { configurable: true, value: dt.files });
      } else if (field.type === 'checkbox' || field.type === 'radio') {
        field.click();
      } else if (field.tagName === 'SELECT') {
        field.value = field.options?.[1]?.value || field.options?.[0]?.value || '';
      } else {
        field.value = field.type === 'number' ? '42' : 'coverage';
      }
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    } catch {
      // Keep interacting with the rest of the DOM.
    }
  }

  const clickables = Array.from(
    container.querySelectorAll(
      'button, summary, [role="button"], [role="tab"], [role="option"], [data-radix-collection-item]'
    )
  ).slice(0, 35);
  for (const element of clickables) {
    try {
      element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      element.click();
      await wait(0);
    } catch {
      // Best-effort coverage interaction.
    }
  }
}

async function renderElement(element, options = {}) {
  const host = document.createElement('div');
  host.style.width = options.width || '1280px';
  host.style.minHeight = options.minHeight || '720px';
  host.dataset.coverageHost = options.name || 'product-area';
  document.body.appendChild(host);
  const root = createRoot(host);

  try {
    root.render(
      <CoverageProviders
        route={options.route}
        routePath={options.routePath}
        bare={options.bare}
      >
        {element}
      </CoverageProviders>
    );
    await wait(options.waitMs ?? 25);
    await interact(host);
    await wait(options.waitMs ?? 25);
    const boundaryErrors = host.querySelectorAll('[data-coverage-error]').length;
    return { ok: boundaryErrors === 0, boundaryErrors };
  } catch (error) {
    return { ok: false, error: error?.message || String(error), boundaryErrors: 1 };
  } finally {
    try {
      root.unmount();
    } catch {
      // Ignore cleanup failures.
    }
    host.remove();
  }
}

async function renderCandidate(candidate, index) {
  const props = getCandidateProps(candidate.name, candidate.path);
  return renderElement(buildCandidateElement(candidate), {
    name: `candidate-${index}`,
    route: props.route,
    routePath: props.routePath,
    waitMs: 10,
  });
}

async function runDirectScenarios(group, summary) {
  const scenariosByGroup = {
    'pulse-flow': [
      {
        name: 'PulseFlowRunDetail route',
        element: <PulseFlowRunDetail />,
        route: '/pulse/flows/flow-coverage/runs/run-coverage',
        routePath: '/pulse/flows/:flowId/runs/:runId',
        waitMs: 80,
      },
      {
        name: 'PulseFlows route',
        element: <PulseFlows />,
        route: '/pulse/flows',
        routePath: '/pulse/flows',
        waitMs: 60,
      },
      {
        name: 'Pulse metrics, pipeline, RCA audit, and stage loader',
        element: (
          <div>
            <FlowMetricsPanel
              tab="tokens"
              totals={{ tokensIn: 33000, tokensOut: 5200, cost: 1.3, stages: 2 }}
              contextPeak={{
                maxPeak: 42000,
                pctOfWindow: 0.33,
                windowTokens: 128000,
                perStage: [
                  { stage: 'rca', peakContext: 32000 },
                  { stage: 'coder', peakContext: 42000 },
                ],
              }}
              stageModel="gpt-5-codex"
            />
            <FlowMetricsPanel
              tab="context"
              totals={{ tokensIn: 33000, tokensOut: 5200, cost: 1.3, stages: 2 }}
              contextPeak={{
                maxPeak: 42000,
                pctOfWindow: 0.33,
                windowTokens: 128000,
                perStage: [
                  { stage: 'rca', peakContext: 32000 },
                  { stage: 'coder', peakContext: 42000 },
                ],
              }}
              stageModel="gpt-5-codex"
            />
            <PulsePipelineStepper
              stages={sampleStages}
              runStatus="running"
              currentNodeId="coder"
              cycleCount={1}
              onSelect={noop}
            />
            <PulsePipelineStepper
              stages={sampleStages}
              runStatus="running"
              currentNodeId="coder"
              cycleCount={1}
              size="mini"
            />
            <PulseRcaContextAudit
              events={samplePulseEvents}
              contextBundles={[
                {
                  bundle_type: 'rca',
                  token_estimate: 6200,
                  metadata: {
                    naive_token_estimate: 22000,
                    packed_spans: 14,
                    source_count: 9,
                  },
                  dependencies: {
                    items: [{ name: 'PulseFlowRunDetail', reason: 'route component' }],
                    external_package_items: [{ name: 'react-router-dom' }],
                  },
                },
              ]}
            />
            <StageEventsLoader sessionId="session-coder-2" active onEvents={noop} />
          </div>
        ),
        route: '/pulse/flows/flow-coverage/runs/run-coverage',
        routePath: '/pulse/flows/:flowId/runs/:runId',
        waitMs: 80,
      },
    ],
    'interview-live': [
      {
        name: 'SessionLiveMonitor route',
        element: <SessionLiveMonitor />,
        route: '/interview/sessions/session-live/live',
        routePath: '/interview/sessions/:id/live',
        waitMs: 80,
      },
      {
        name: 'InterviewAudit route',
        element: <InterviewAudit />,
        route: '/interview/audit',
        routePath: '/interview/audit',
        waitMs: 80,
      },
      {
        name: 'CandidateRoom signed room',
        element: <CandidateRoom />,
        route: '/interview/room/session-live?t=room-token&singleScreen=0',
        routePath: '/interview/room/:sessionId',
        bare: true,
        waitMs: 120,
      },
    ],
    'knowledge-document': [
      {
        name: 'Knowledge Hub and document viewers',
        element: (
          <div>
            <KnowledgeHubInitial isTitleBtn />
            <KHubResources />
            <DocumentViewer
              file={samplePdf}
              convertedData={convertedDocument}
              showOriginal={false}
              documentType="resume"
              documentTemplate="professional"
            />
            <DocumentViewer file={samplePdf} showOriginal documentType="resume" />
          </div>
        ),
        route: '/knowledge-hub',
        routePath: '/knowledge-hub',
        waitMs: 80,
      },
    ],
    'notebook-canvas-chat': [
      {
        name: 'PromptEnhanceButton async states',
        element: (
          <PromptEnhanceButton
            getValue={() => 'Improve this deterministic coverage prompt'}
            getMetadata={() => ({ area: 'product-coverage' })}
            onEnhanced={noop}
            onLoadingChange={noop}
          />
        ),
        waitMs: 80,
      },
    ],
  };

  const scenarios = scenariosByGroup[group] || [];
  summary.scenarios += scenarios.length;

  if (group === 'pulse-flow') {
    derivePipelineState(FLOW_PIPELINE, {
      stages: sampleStages,
      runStatus: 'running',
      currentNodeId: 'coder',
    });
    deriveLoopArcs(FLOW_PIPELINE, sampleStages);
  }

  if (group === 'interview-live') {
    const ics = buildInterviewIcs({
      sessionId: 'session-live',
      summary: 'Coverage interview, deterministic',
      description: 'Line one\nLine two; with comma',
      startIso: '2026-06-20T09:30:00.000Z',
      durationMinutes: 45,
      url: 'https://coverage.invalid/interview',
    });
    summary.utilities += ics.includes('BEGIN:VCALENDAR') ? 1 : 0;
    downloadIcs('coverage.ics', ics);
  }

  for (const scenario of scenarios) {
    const result = await renderElement(scenario.element, scenario);
    if (result.ok) {
      summary.rendered += 1;
    } else {
      summary.failedRenders.push({
        path: 'direct-scenario',
        exportName: scenario.name,
        error: result.error || `boundary errors: ${result.boundaryErrors}`,
      });
    }
  }
}

export async function exerciseProductAreaCoverage(group = 'pulse-flow') {
  installBrowserMocks();

  const selectedModules = Object.entries(modules)
    .filter(([path]) => shouldImportPath(path, group))
    .sort(([a], [b]) => a.localeCompare(b));

  const summary = {
    group,
    expectedModules: selectedModules.length,
    loadedModules: 0,
    candidates: 0,
    scenarios: 0,
    utilities: 0,
    rendered: 0,
    failedImports: [],
    failedRenders: [],
  };

  await runDirectScenarios(group, summary);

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
          error: result.error || `boundary errors: ${result.boundaryErrors}`,
        });
      }
    }
  }

  return summary;
}
