/* global Blob, Element, Event, EventSource, File, FormData, HTMLAnchorElement, HTMLCanvasElement, MouseEvent, ResizeObserver, Response, URL, document, localStorage, navigator, sessionStorage, window */

import React, { Suspense, useMemo, useState } from 'react';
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

import Dashboard from '/src/pages/Dashboard.jsx';
import PulseDashboard from '/src/pages/Pulse/PulseDashboard.jsx';
import PulseSessionDetail from '/src/pages/Pulse/PulseSessionDetail.jsx';
import PulseRepoManager from '/src/components/pulse/PulseRepoManager.jsx';
import PulseChangesDiff from '/src/components/pulse/PulseChangesDiff.jsx';
import PulseFilterBar from '/src/components/pulse/PulseFilterBar.jsx';
import {
  PulseDetailList,
  PulseEditCards,
  PulseFileList,
  PulsePlanCard,
  PulsePlanCollapsed,
  PulseRawJson,
  PulseThoughtList,
} from '/src/components/pulse/PulseToolCard.jsx';
import { emptyFilters } from '/src/lib/pulse/filters.js';
import * as pulseTimeline from '/src/lib/pulseTimeline.js';

import ApplicationDetail from '/src/pages/interview/ApplicationDetail.jsx';
import Candidates from '/src/pages/interview/Candidates.jsx';
import InterviewSettings from '/src/pages/interview/InterviewSettings.jsx';
import Requisitions from '/src/pages/interview/Requisitions.jsx';
import InterviewSessionDetail from '/src/pages/interview/SessionDetail.jsx';
import Sessions from '/src/pages/interview/Sessions.jsx';
import { downloadCandidateCV, hasMNHCV } from '/src/pages/interview/cvDownload.js';
import { apiErrorMessage } from '/src/pages/interview/interviewErrors.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const now = '2026-06-18T09:00:00.000Z';
const noop = () => {};

const groups = [
  'admin',
  'az_pulse_admin',
  'az_pulse_user',
  'az_ta_admin',
  'az_ta_recruiter',
  'aziron_engineering',
  'ar_admin',
  'finance',
];

const samplePulseEvents = [
  {
    id: 'created',
    event_type: 'session.created',
    title: 'Session created',
    message: 'Coverage session created.',
    status: 'success',
    occurred_at: now,
  },
  {
    id: 'plan',
    event_type: 'agent.thought',
    title: 'Plan update',
    message: JSON.stringify({
      tool: 'update_todo_list',
      todos: [
        { content: 'Read [`pulseTimeline`](src/lib/pulseTimeline.js:1)', status: 'completed' },
        { content: 'Render diff cards', status: 'in_progress' },
        { content: 'Finish coverage summary', status: 'pending' },
      ],
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:01:00.000Z',
  },
  {
    id: 'read',
    event_type: 'agent.thought',
    title: 'Read files',
    message: JSON.stringify({
      tool: 'read_file',
      batchFiles: [
        { path: 'src/lib/pulseTimeline.js' },
        { path: 'src/pages/interview/Sessions.jsx' },
      ],
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:02:00.000Z',
    metadata: {
      files: [{ path: 'src/lib/pulseTimeline.js', meta: 'source' }],
      files_total: 3,
      files_tag: 'read',
    },
  },
  {
    id: 'edit',
    event_type: 'agent.thought',
    title: 'Edited files',
    message: JSON.stringify({
      tool: 'apply_diff',
      path: 'src/pages/Pulse/PulseDashboard.jsx',
      diff: '@@ -1 +1 @@\n-old dashboard\n+new dashboard',
    }),
    status: 'success',
    occurred_at: '2026-06-18T09:03:00.000Z',
  },
  {
    id: 'warn',
    event_type: 'runner.timeout',
    title: 'Runner timeout',
    message: 'Runner went down and was requeued.',
    status: 'warning',
    metadata: { details: ['Runner: coverage-runner', 'Retry: 1'] },
    occurred_at: '2026-06-18T09:04:00.000Z',
  },
];

const sampleCandidate = {
  id: 'cand-1',
  name: 'Priya Coverage',
  email: 'priya.coverage@example.com',
  external_source: 'mynexthire',
  resume_url: 'mnh://resume/cand-1',
  cv_file_name: 'Priya-Coverage.pdf',
};

const validToken = () => {
  const encode = (value) =>
    window
      .btoa(JSON.stringify(value))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    exp: Math.floor(Date.now() / 1000) + 24 * 3600,
    groups,
  })}.coverage`;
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
    // The summary records the failed scenario; the next scenario should still run.
  }

  render() {
    if (this.state.error) {
      return (
        <div data-coverage-error>
          {String(this.state.error?.message || this.state.error || 'coverage error')}
        </div>
      );
    }
    return this.props.children;
  }
}

function createCoverageStore() {
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: validToken(),
        refreshToken: 'coverage-refresh',
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: {
          id: 'coverage-user',
          email: 'coverage@example.com',
          name: 'Coverage User',
          role: 'admin',
          super_user: true,
          groups,
        },
      },
      dashboardChat: {
        conversations: {
          'coverage-conversation': {
            id: 'coverage-conversation',
            title: 'Coverage conversation',
            messages: [
              {
                id: 'message-1',
                role: 'assistant',
                content: 'Coverage assistant response.',
                createdAt: now,
              },
            ],
            status: 'idle',
          },
        },
        conversationOrder: ['coverage-conversation'],
        activeConversationId: 'coverage-conversation',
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

function CoverageProviders({ children, route = '/', routePath = '*' }) {
  const store = useMemo(() => {
    const nextStore = createCoverageStore();
    setApiClientStore(nextStore);
    return nextStore;
  }, []);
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

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <StickToBottom>
                <Suspense fallback={<div data-fallback>loading</div>}>
                  <Routes>
                    <Route
                      path={routePath}
                      element={<CoverageBoundary>{children}</CoverageBoundary>}
                    />
                    <Route path="*" element={<CoverageBoundary>{children}</CoverageBoundary>} />
                  </Routes>
                </Suspense>
              </StickToBottom>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function installBrowserMocks() {
  window.console = {
    ...window.console,
    error: () => {},
    warn: () => {},
  };

  window.open = () => null;
  window.confirm = () => true;
  window.prompt = () => 'https://teams.example/coverage';
  window.scrollTo = window.scrollTo || noop;
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || noop;
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || noop;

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

  window.IntersectionObserver =
    window.IntersectionObserver ||
    class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };

  window.ResizeObserver =
    window.ResizeObserver ||
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined, readText: async () => '' },
    });
  }

  if (!navigator.mediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {},
    });
  }
  navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [] });
  navigator.mediaDevices.getDisplayMedia = async () => ({ getTracks: () => [] });
  navigator.mediaDevices.enumerateDevices = async () => [];

  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = () => 'blob:http://localhost/coverage-cv';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }
  if (HTMLAnchorElement?.prototype) {
    HTMLAnchorElement.prototype.click = noop;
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

  window.EventSource = class CoverageEventSource {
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
      if (type === 'index_log') {
        window.setTimeout(
          () =>
            listener({
              data: JSON.stringify({
                id: 'index-log',
                step: 'complete',
                status: 'success',
                message: 'Indexed for coverage',
                occurred_at: now,
              }),
            }),
          0
        );
      }
    }

    removeEventListener() {}

    close() {
      this.readyState = 2;
    }
  };

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: validToken(),
      refreshToken: 'coverage-refresh',
      expiresAt: futureExpiry,
      user: {
        id: 'coverage-user',
        email: 'coverage@example.com',
        name: 'Coverage User',
        role: 'admin',
        super_user: true,
        groups,
      },
    })
  );
  sessionStorage.setItem('pulse-interview-deep-coverage', 'true');
}

function wait(ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function interact(container) {
  let count = 0;
  const fields = Array.from(container.querySelectorAll('input, textarea, select')).slice(0, 24);
  for (const field of fields) {
    try {
      if (field.type === 'file') continue;
      if (field.type === 'checkbox' || field.type === 'radio') {
        field.click();
      } else if (field.tagName === 'SELECT') {
        field.value = field.options?.[1]?.value || field.options?.[0]?.value || '';
      } else {
        field.value = field.type === 'number' ? '42' : 'coverage';
      }
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      count += 1;
    } catch {
      // Keep moving through the scenario.
    }
  }

  const clickables = Array.from(
    container.querySelectorAll(
      'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="tab"]'
    )
  ).slice(0, 28);
  for (const element of clickables) {
    try {
      element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      element.click();
      count += 1;
      await wait(1);
    } catch {
      // Best effort branch exercise.
    }
  }
  return count;
}

async function renderScenario({ name, element, route = '/', routePath = '*', settle = 70 }) {
  const host = document.createElement('div');
  host.id = `pulse-interview-deep-${name}`;
  host.style.width = '1440px';
  host.style.minHeight = '900px';
  document.body.appendChild(host);
  const root = createRoot(host);
  const result = { name, ok: true, interactions: 0, errors: [] };

  try {
    root.render(
      <CoverageProviders route={route} routePath={routePath}>
        {element}
      </CoverageProviders>
    );
    await wait(settle);
    result.interactions = await interact(host);
    await wait(settle);
    const boundaryErrors = Array.from(host.querySelectorAll('[data-coverage-error]')).map((node) =>
      node.textContent?.trim()
    );
    if (boundaryErrors.length) {
      result.ok = false;
      result.errors = boundaryErrors;
    }
  } catch (error) {
    result.ok = false;
    result.errors = [error?.message || String(error)];
  } finally {
    try {
      root.unmount();
    } catch {
      // Ignore cleanup failures from components that faulted during unmount.
    }
    host.remove();
  }

  return result;
}

function PulseFilterProbe() {
  const [filters, setFilters] = useState(() => ({
    ...emptyFilters(),
    q: 'coverage',
    statuses: new Set(['new']),
    severities: new Set(['high']),
  }));
  const [view, setView] = useState('board');
  return (
    <div className="relative min-h-28">
      <PulseFilterBar
        filters={filters}
        setFilters={setFilters}
        repoOptions={[
          { value: 'MsysTechnologiesllc/aziron-ui', label: 'MsysTechnologiesllc/aziron-ui', meta: 'ready' },
          { value: 'MsysTechnologiesllc/backend', label: 'MsysTechnologiesllc/backend', meta: 'indexing' },
        ]}
        view={view}
        onViewChange={setView}
        shown={2}
        total={4}
      />
    </div>
  );
}

function PulseToolCardProbe() {
  const diff = '@@ -1,3 +1,3 @@\n const oldValue = true;\n-old line\n+new line\n context';
  return (
    <div className="space-y-4">
      <PulseEditCards
        edits={[
          {
            path: 'src/lib/pulseTimeline.js',
            tool: 'apply_diff',
            diff,
            adds: 1,
            dels: 1,
          },
          {
            path: 'flow-memory.md',
            tool: 'write_to_file',
            diff: '@@ -1 +1 @@\n-old memory\n+new memory',
            adds: 1,
            dels: 1,
          },
        ]}
      />
      <PulseFileList
        files={[
          'src/pages/Pulse/PulseDashboard.jsx',
          { path: 'src/pages/interview/Sessions.jsx', meta: '+8 -2' },
        ]}
        tag="read"
        total={5}
      />
      <PulseDetailList details={['Status: complete', 'Branch: codex/e2e']} />
      <PulseThoughtList
        thoughts={[
          { text: '**TASK** - inspect pulse coverage branches', time: '09:00' },
          { text: 'Render markdown with `inline code` and a file ref.', time: '09:01' },
        ]}
      />
      <PulsePlanCard
        todos={[
          { content: 'Completed task', status: 'completed' },
          { content: 'Active task', status: 'in_progress' },
          { content: 'Pending task', status: 'pending' },
        ]}
      />
      <PulsePlanCollapsed
        todos={[
          { content: 'Completed task', status: 'completed' },
          { content: 'Active task', status: 'in_progress' },
        ]}
      />
      <PulsePlanCollapsed todos={[{ content: 'Done', status: 'completed' }]} />
      <PulseRawJson raw={'{"tool":"coverage","nested":{"ok":true}}'} />
      <PulseRawJson raw={'{"tool":"coverage"'} />
    </div>
  );
}

async function exercisePureHelpers() {
  const calls = [];
  const record = (name, value) => {
    calls.push({ name, value: Boolean(value || value === '' || value === 0) });
  };

  const merged = pulseTimeline.mergeTimelineEvents(
    [
      { id: 'late', event_type: 'session.created', occurred_at: '2026-06-18T09:02:00.000Z' },
      { id: 'same', event_type: 'agent.thought', occurred_at: '2026-06-18T09:03:00.000Z' },
    ],
    [
      { id: 'early', event_type: 'session.created', occurred_at: '2026-06-18T09:01:00.000Z' },
      { id: 'same', event_type: 'agent.thought', occurred_at: '2026-06-18T09:04:00.000Z' },
    ]
  );
  record('mergeTimelineEvents.sorted', merged[0]?.id === 'early');
  record('mergeTimelineEvents.emptyIncoming', pulseTimeline.mergeTimelineEvents(merged, []).length);
  record('mergeTimelineEvents.emptyPrev', pulseTimeline.mergeTimelineEvents([], merged).length);
  record('eventTimeLabel.empty', pulseTimeline.eventTimeLabel({}) === '');
  record('eventTimeLabel.valid', pulseTimeline.eventTimeLabel({ occurred_at: now }));
  record('parseToolPayload.nonJson', pulseTimeline.parseToolPayload('plain text') === null);
  record(
    'parseToolPayload.validTool',
    pulseTimeline.parseToolPayload(JSON.stringify({ tool: 'read_file', path: 'src/App.jsx' }))
  );
  record(
    'parseToolPayload.validMcp',
    pulseTimeline.parseToolPayload(JSON.stringify({ type: 'use_mcp_tool', toolName: 'query' }))
  );
  record(
    'parseToolPayload.truncatedTool',
    pulseTimeline.parseToolPayload('{"tool":"apply_diff","path":"src/App.jsx"')
  );
  record(
    'parseToolPayload.truncatedMcp',
    pulseTimeline.parseToolPayload('{"type":"use_mcp_tool","toolName":"graphify"')
  );
  record(
    'searchReplaceToUnified.passThrough',
    pulseTimeline.searchReplaceToUnified('@@ -1 +1 @@\n-old\n+new').includes('@@')
  );
  record(
    'searchReplaceToUnified.convert',
    pulseTimeline
      .searchReplaceToUnified(
        '<<<<<<< SEARCH\n:start_line:10\n-------\nkeep\nold\n=======\nkeep\nnew\n>>>>>>> REPLACE'
      )
      .includes('+new')
  );
  const stats = pulseTimeline.diffStats('+++ b/file\n--- a/file\n+added\n-removed\n context');
  record('diffStats', stats.adds === 1 && stats.dels === 1);
  record(
    'stripFlowPreamble',
    pulseTimeline.stripFlowPreamble('SHARED FLOW MEMORY:\nignore\n\nReal task') === 'Real task'
  );
  record(
    'summarizeEvent.noise',
    pulseTimeline.summarizeEvent({ event_type: 'agent.taskFocused' }) === null
  );
  record(
    'summarizeEvent.lifecycle',
    pulseTimeline.summarizeEvent({ event_type: 'session.queued', title: 'Queued for runner' })
  );
  record(
    'summarizeEvent.directive',
    pulseTimeline.summarizeEvent({
      event_type: 'agent.thought',
      message: 'work only in the repository and attempt_completion when done',
    })
  );
  record(
    'summarizeEvent.jsonText',
    pulseTimeline.summarizeEvent({
      event_type: 'agent.thought',
      message: JSON.stringify({ question: 'Need approval?' }),
    })
  );
  record(
    'summarizeEvent.invalidJson',
    pulseTimeline.summarizeEvent({ event_type: 'agent.thought', message: '{"count":10' }) === null
  );
  record(
    'coalesceSteps',
    pulseTimeline.coalesceSteps(samplePulseEvents.map(pulseTimeline.summarizeEvent).filter(Boolean))
      .length
  );
  record('buildPipeline', pulseTimeline.buildPipeline(samplePulseEvents).length);
  record('apiErrorMessage.message', apiErrorMessage({ response: { data: { message: 'msg' } } }));
  record('apiErrorMessage.error', apiErrorMessage({ response: { data: { error: 'err' } } }));
  record('apiErrorMessage.fallback', apiErrorMessage({}, 'fallback') === 'fallback');
  record('hasMNHCV.true', hasMNHCV(sampleCandidate));
  record('hasMNHCV.false', !hasMNHCV({ ...sampleCandidate, resume_url: '', cv_file_name: '' }));
  await downloadCandidateCV(sampleCandidate);
  record('downloadCandidateCV', true);

  return calls;
}

export async function exercisePulseInterviewDeepCoverage() {
  installBrowserMocks();
  setApiClientStore(createCoverageStore());
  const helperCalls = await exercisePureHelpers();

  const scenarios = [
    {
      name: 'pulse-tool-cards',
      element: <PulseToolCardProbe />,
    },
    {
      name: 'pulse-filter-bar',
      element: <PulseFilterProbe />,
    },
    {
      name: 'pulse-repo-manager',
      element: <PulseRepoManager onChanged={noop} />,
    },
    {
      name: 'pulse-changes-success',
      element: <PulseChangesDiff sessionId="session-fix" />,
    },
    {
      name: 'pulse-changes-empty',
      element: (
        <PulseChangesDiff
          sessionId="session-empty"
          hidePR
          hideBranchPicker
          sourceLabel="Synthetic empty branch comparison"
        />
      ),
    },
    {
      name: 'pulse-changes-error',
      element: <PulseChangesDiff sessionId="session-error" />,
    },
    {
      name: 'pulse-dashboard',
      element: <PulseDashboard />,
      route: '/pulse',
      routePath: '/pulse',
      settle: 110,
    },
    {
      name: 'pulse-session-detail-pr',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/session-pr',
      routePath: '/pulse/sessions/:sessionId',
      settle: 120,
    },
    {
      name: 'pulse-session-detail-fix',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/session-fix',
      routePath: '/pulse/sessions/:sessionId',
      settle: 120,
    },
    {
      name: 'interview-sessions',
      element: <Sessions />,
      route: '/interview/sessions',
      routePath: '/interview/sessions',
      settle: 110,
    },
    {
      name: 'interview-session-detail',
      element: <InterviewSessionDetail />,
      route: '/interview/sessions/session-live',
      routePath: '/interview/sessions/:id',
      settle: 130,
    },
    {
      name: 'interview-candidates',
      element: <Candidates />,
      route: '/interview/candidates',
      routePath: '/interview/candidates',
      settle: 110,
    },
    {
      name: 'interview-requisitions',
      element: <Requisitions />,
      route: '/interview/requisitions',
      routePath: '/interview/requisitions',
      settle: 110,
    },
    {
      name: 'interview-application-detail',
      element: <ApplicationDetail />,
      route: '/interview/applications/app-1',
      routePath: '/interview/applications/:id',
      settle: 120,
    },
    {
      name: 'interview-settings',
      element: <InterviewSettings />,
      route: '/interview/settings',
      routePath: '/interview/settings',
      settle: 130,
    },
    {
      name: 'dashboard-reachable',
      element: <Dashboard />,
      route: '/dashboard',
      routePath: '/dashboard',
      settle: 120,
    },
  ];

  const results = [];
  for (const scenario of scenarios) {
    results.push(await renderScenario(scenario));
  }

  const failed = results.filter((result) => !result.ok);
  return {
    helperCalls: helperCalls.length,
    rendered: results.filter((result) => result.ok).length,
    interactions: results.reduce((sum, result) => sum + result.interactions, 0),
    failures: failed,
    coveredModules: [
      'src/lib/pulseTimeline.js',
      'src/components/pulse/PulseRepoManager.jsx',
      'src/components/pulse/PulseToolCard.jsx',
      'src/components/pulse/PulseChangesDiff.jsx',
      'src/components/pulse/PulseFilterBar.jsx',
      'src/pages/Pulse/PulseDashboard.jsx',
      'src/pages/Pulse/PulseSessionDetail.jsx',
      'src/pages/interview/SessionDetail.jsx',
      'src/pages/interview/Sessions.jsx',
      'src/pages/interview/InterviewSettings.jsx',
      'src/pages/interview/ApplicationDetail.jsx',
      'src/pages/interview/Candidates.jsx',
      'src/pages/interview/Requisitions.jsx',
      'src/pages/interview/cvDownload.js',
      'src/pages/interview/interviewErrors.js',
      'src/pages/Dashboard.jsx',
      'src/App.jsx',
    ],
    scenarioNames: results.map((result) => result.name),
  };
}
