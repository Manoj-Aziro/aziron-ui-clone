/* global Element, Event, HTMLAnchorElement, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, ResizeObserver, document, localStorage, navigator, sessionStorage, window */

import React, { Suspense, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import apiClient, { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';

import Applications from '/src/pages/interview/Applications.jsx';
import ApplicationDetail from '/src/pages/interview/ApplicationDetail.jsx';
import Candidates from '/src/pages/interview/Candidates.jsx';
import InterviewSettings from '/src/pages/interview/InterviewSettings.jsx';
import Requisitions from '/src/pages/interview/Requisitions.jsx';
import SessionDetail from '/src/pages/interview/SessionDetail.jsx';
import Sessions from '/src/pages/interview/Sessions.jsx';
import PulseDashboard from '/src/pages/Pulse/PulseDashboard.jsx';
import PulseFlowRunDetail from '/src/pages/Pulse/PulseFlowRunDetail.jsx';
import PulseSessionDetail from '/src/pages/Pulse/PulseSessionDetail.jsx';
import {
  buildPipeline,
  coalesceSteps,
  diffStats,
  eventTimeLabel,
  mergeTimelineEvents,
  parseToolPayload,
  searchReplaceToUnified,
  stripFlowPreamble,
  summarizeEvent,
} from '/src/lib/pulseTimeline.js';

const noop = () => {};
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const adminGroups = [
  'admin',
  'az_pulse_admin',
  'az_pulse_user',
  'az_ta_admin',
  'az_ta_recruiter',
  'aziron_engineering',
  'ar_admin',
];
const restrictedGroups = ['finance_viewer'];

function validToken(groups = adminGroups) {
  const encode = (value) =>
    window
      .btoa(JSON.stringify(value))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    exp: Math.floor(Date.now() / 1000) + 24 * 3600,
    groups,
    user_id: 'branch-sweep-user',
  })}.coverage`;
}

function authState(restricted = false) {
  const groups = restricted ? restrictedGroups : adminGroups;
  return {
    token: validToken(groups),
    refreshToken: 'branch-refresh',
    expiresAt: futureExpiry,
    user: {
      id: restricted ? 'restricted-branch-user' : 'branch-sweep-user',
      email: restricted ? 'restricted.branch@example.com' : 'branch.sweep@example.com',
      name: restricted ? 'Restricted Branch User' : 'Branch Sweep User',
      role: restricted ? 'viewer' : 'admin',
      super_user: !restricted,
      groups,
    },
  };
}

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    window.__interviewPulseBranchSweepErrors.push(error?.message || String(error));
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function createCoverageStore({ restricted = false } = {}) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        ...authState(restricted),
        loading: false,
        status: 'success',
        error: null,
      },
      dashboardChat: {
        conversations: {},
        conversationOrder: [],
        activeConversationId: null,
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

function CoverageProviders({ children, route = '/', routePath = '*', restricted = false }) {
  const store = useMemo(() => {
    const nextStore = createCoverageStore({ restricted });
    setApiClientStore(nextStore);
    return nextStore;
  }, [restricted]);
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
              <Suspense fallback={<div data-fallback>loading</div>}>
                <Routes>
                  <Route
                    path={routePath}
                    element={<CoverageBoundary>{children}</CoverageBoundary>}
                  />
                  <Route path="*" element={<CoverageBoundary>{children}</CoverageBoundary>} />
                </Routes>
              </Suspense>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function installScenarioTransport() {
  if (window.__interviewPulseBranchSweepTransportInstalled) return;
  window.__interviewPulseBranchSweepTransportInstalled = true;

  apiClient.interceptors.request.use((config) => {
    const headers = { ...(config.headers || {}) };
    headers['x-branch-sweep-scenario'] =
      window.__interviewPulseBranchSweepScenario || 'default';
    return { ...config, headers };
  });

  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set('x-branch-sweep-scenario', window.__interviewPulseBranchSweepScenario || 'default');
    return nativeFetch(input, { ...init, headers });
  };
}

function eventBatchForScenario() {
  const scenario = String(window.__interviewPulseBranchSweepScenario || '');
  if (scenario.includes('no-timeline')) return [];
  const failed = scenario.includes('failed');
  return [
    {
      id: 'stream-created',
      event_type: 'session.created',
      title: 'Session created',
      message: 'Streamed branch sweep event.',
      status: 'success',
      occurred_at: new Date().toISOString(),
    },
    {
      id: 'stream-read',
      event_type: 'agent.thought',
      title: 'Read source',
      message: JSON.stringify({
        tool: 'read_file',
        batchFiles: [
          { path: 'src/pages/Pulse/PulseSessionDetail.jsx' },
          { path: 'src/lib/pulseTimeline.js' },
        ],
      }),
      status: 'success',
      occurred_at: new Date(Date.now() + 1000).toISOString(),
    },
    {
      id: failed ? 'stream-failed' : 'stream-completed',
      event_type: failed ? 'runner.requeued' : 'session.completed',
      title: failed ? 'Runner timeout' : 'Pull request opened',
      message: failed ? 'Synthetic stream failure.' : 'Synthetic stream completed.',
      status: failed ? 'failed' : 'completed',
      occurred_at: new Date(Date.now() + 2000).toISOString(),
    },
  ];
}

function installBrowserMocks() {
  window.__interviewPulseBranchSweepErrors = [];
  window.__interviewPulseBranchSweepScenario = 'default';
  window.console = {
    ...window.console,
    error: () => {},
    warn: () => {},
  };

  window.open = () => null;
  window.confirm = () => true;
  window.prompt = () => 'https://teams.example/branch-sweep';
  window.scrollTo = window.scrollTo || noop;
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || noop;
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || noop;
  HTMLElement.prototype.scrollTo =
    HTMLElement.prototype.scrollTo ||
    function scrollTo(options = {}) {
      this.scrollTop = typeof options === 'object' ? options.top || 0 : 0;
    };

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

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) =>
    typeof nativeCreateObjectURL === 'function'
      ? nativeCreateObjectURL(blob)
      : `blob:interview-pulse-branch-${blob?.size || 0}`;
  window.URL.revokeObjectURL = (url) => {
    if (typeof nativeRevokeObjectURL === 'function') nativeRevokeObjectURL(url);
  };
  HTMLAnchorElement.prototype.click = noop;

  window.EventSource = class CoverageEventSource {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      window.setTimeout(() => this.onopen?.({ type: 'open' }), 0);
    }

    addEventListener(type, listener) {
      if (type === 'timeline' || type === 'message') {
        window.setTimeout(
          () =>
            listener({
              data: JSON.stringify({ events: eventBatchForScenario() }),
            }),
          10
        );
      }
      if (type === 'index_log') {
        window.setTimeout(
          () =>
            listener({
              data: JSON.stringify({
                id: 'index-branch',
                step: 'complete',
                status: 'success',
                message: 'Indexed deterministic branch sweep repo',
                occurred_at: new Date().toISOString(),
              }),
            }),
          10
        );
      }
    }

    removeEventListener() {}

    close() {
      this.readyState = 2;
    }
  };

  installScenarioTransport();
  localStorage.setItem('aziron-auth', JSON.stringify(authState(false)));
  localStorage.setItem('aziron:left-sidebar-open', 'false');
  sessionStorage.setItem('interview-pulse-branch-sweep-coverage', 'true');
}

function wait(ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitFor(predicate, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await wait(25);
  }
  return false;
}

function textOf(node) {
  return (node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function findButton(root, matcher) {
  return Array.from(root.querySelectorAll('button, [role="button"], summary, a')).find((button) => {
    const text = textOf(button);
    const title = button.getAttribute?.('title') || '';
    const label = button.getAttribute?.('aria-label') || '';
    const haystack = `${text} ${title} ${label}`.trim();
    return typeof matcher === 'string' ? haystack.includes(matcher) : matcher(button, haystack);
  });
}

function click(element) {
  if (!element || element.disabled || element.getAttribute?.('aria-disabled') === 'true') {
    return false;
  }
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  element.click();
  return true;
}

function clickButton(root, matcher) {
  return click(findButton(root, matcher));
}

function setNativeValue(element, value) {
  if (!element) return false;
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) descriptor.set.call(element, value);
  else element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function pressKey(element, key, options = {}) {
  const target = element || window;
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ctrlKey: Boolean(options.ctrlKey),
      metaKey: Boolean(options.metaKey),
      altKey: Boolean(options.altKey),
    })
  );
}

function fillVisibleFields(root, token = 'branch coverage') {
  let count = 0;
  for (const field of Array.from(root.querySelectorAll('input, textarea, select')).slice(0, 24)) {
    try {
      if (field.type === 'file' || field.disabled || field.readOnly) continue;
      if (field.type === 'checkbox' || field.type === 'radio') {
        if (click(field)) count += 1;
      } else if (field.tagName === 'SELECT') {
        const option = Array.from(field.options || []).find((item) => item.value) || field.options?.[0];
        if (option && setNativeValue(field, option.value)) count += 1;
      } else if (field.type === 'datetime-local') {
        if (setNativeValue(field, '2026-06-21T09:30')) count += 1;
      } else if (field.type === 'number') {
        if (setNativeValue(field, '2')) count += 1;
      } else {
        if (setNativeValue(field, token)) count += 1;
      }
    } catch {
      // Best-effort branch exercise.
    }
  }
  return count;
}

async function clickLabels(root, labels, delay = 45) {
  let count = 0;
  for (const label of labels) {
    try {
      if (clickButton(root, label)) {
        count += 1;
        await wait(delay);
      }
    } catch {
      // Keep sweeping independent branches.
    }
  }
  return count;
}

async function lightInteract(root, limit = 10) {
  let count = fillVisibleFields(root);
  const buttons = Array.from(root.querySelectorAll('button:not([disabled]), summary')).slice(
    0,
    limit
  );
  for (const button of buttons) {
    try {
      if (click(button)) count += 1;
      await wait(12);
    } catch {
      // Keep sweeping independent branches.
    }
  }
  return count;
}

async function renderScenario({
  name,
  element,
  route = '/',
  routePath = '*',
  settle = 160,
  interact = lightInteract,
  restricted = false,
}) {
  window.__interviewPulseBranchSweepScenario = name;
  localStorage.setItem('aziron-auth', JSON.stringify(authState(restricted)));

  const host = document.createElement('div');
  host.dataset.coverageHost = name;
  host.style.width = '1440px';
  host.style.minHeight = '900px';
  document.body.appendChild(host);
  const root = createRoot(host);
  const result = { name, ok: true, interactions: 0, errors: [] };

  try {
    root.render(
      <CoverageProviders route={route} routePath={routePath} restricted={restricted}>
        {element}
      </CoverageProviders>
    );
    await wait(settle);
    result.interactions = interact ? await interact(host, result) : 0;
    await wait(settle);
    const boundaryErrors = Array.from(host.querySelectorAll('[data-coverage-error]')).map((node) =>
      textOf(node)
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
    await wait(20);
  }

  return result;
}

async function driveRequisitions(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Requisitions'));
  count += fillVisibleFields(host, 'Frontend');
  count += await clickLabels(host, ['New Requisition']);
  await wait(80);
  count += fillVisibleFields(document.body, 'Branch Coverage Engineer');
  count += await clickLabels(document.body, ['Preview', 'Edit', 'Save', 'Cancel'], 70);
  count += await clickLabels(host, ['Edit', 'Delete'], 60);
  return count;
}

async function driveCandidates(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Candidates'));
  count += fillVisibleFields(host, 'Anika');
  count += await clickLabels(host, ['New Candidate']);
  await wait(60);
  count += fillVisibleFields(document.body, 'Coverage Candidate');
  count += await clickLabels(document.body, ['Save', 'Cancel'], 70);
  count += await clickLabels(host, ['CV', 'Edit', 'Delete'], 60);
  return count;
}

async function driveApplications(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Applications'));
  count += fillVisibleFields(host, 'Anika');
  count += await clickLabels(host, ['New Application']);
  await wait(60);
  count += fillVisibleFields(document.body, 'branch');
  count += await clickLabels(document.body, ['Submit Application', 'Cancel'], 70);
  count += await clickLabels(host, ['Precheck', 'Plan'], 70);
  return count;
}

async function driveApplicationDetail(host) {
  let count = 0;
  await waitFor(
    () => host.textContent.includes('Application status') || host.textContent.includes('Application not found')
  );
  count += fillVisibleFields(host, 'Branch detail');
  count += await clickLabels(host, ['Precheck', 'Generate', 'Save', 'Approve', 'Add'], 80);
  return count;
}

async function driveSessions(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Interview Sessions'));
  count += fillVisibleFields(host, 'Anika');
  count += await clickLabels(host, [
    'Schedule Session',
    'Start',
    'Teams',
    'Consent',
    'Transcript',
    'Scorecard',
    'Complete',
    'Cancel',
    'Re-interview',
  ]);
  await wait(60);
  count += fillVisibleFields(document.body, 'Branch session');
  count += await clickLabels(document.body, ['Save', 'Cancel'], 60);
  return count;
}

async function driveSessionDetail(host) {
  let count = 0;
  await waitFor(
    () => host.textContent.includes('Candidate Room Link') || host.textContent.includes('Session')
  );
  count += fillVisibleFields(host, 'Branch session detail');
  count += await clickLabels(host, [
    'Start Session',
    'Complete Session',
    'Edit schedule',
    'Generate candidate link',
    'Generate & email invite',
    'Schedule / Update Teams',
    'Capture Consent',
    'Validate Bot',
    'Join Bot',
    'Leave Bot',
    'Fetch Transcript',
    'Generate Scorecard',
    'Finish',
    'Cancel Session',
    'Re-interview',
  ]);
  count += await clickLabels(document.body, ['Save changes', 'Generate new link', 'Create round'], 70);
  return count;
}

async function driveInterviewSettings(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Interview Settings') || host.textContent.includes('ATS'));
  count += await clickLabels(host, ['Refresh', 'Dry Run', 'Purge Expired', 'Validate', 'Preview Sync', 'Sync Data']);
  count += await clickLabels(host, ['Configure'], 60);
  count += fillVisibleFields(document.body, 'https://mynexthire.example.com');
  count += await clickLabels(document.body, ['Save', 'Cancel'], 60);
  return count;
}

async function drivePulseDashboard(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Pulse'));
  pressKey(window, 'k', { ctrlKey: true });
  count += 1;
  await wait(50);
  count += fillVisibleFields(host, 'branch sweep');
  count += await clickLabels(host, [
    'Refresh',
    'Sync inbox',
    'Stop all',
    'Open Inbox',
    'PR Reviews',
    'In Progress',
    'RCAs',
    'Recent activity',
    'Inbox',
    'Manage Repos',
    'New Incident',
  ]);
  count += await lightInteract(document.body, 8);
  return count;
}

async function drivePulseSessionDetail(host) {
  let count = 0;
  await waitFor(
    () =>
      host.textContent.includes('Branch sweep') ||
      host.textContent.includes('Session not found') ||
      host.textContent.includes('No root cause yet')
  );
  count += await clickLabels(host, [
    'Stop',
    'Re-run',
    'Workspace',
    'Open PR',
    'Review changes',
    'Open editor',
    'Generate fix',
    'Timeline',
    'Context',
    'Evidence',
  ]);
  count += await lightInteract(host, 8);
  return count;
}

async function drivePulseFlowRunDetail(host) {
  let count = 0;
  await waitFor(
    () => host.textContent.includes('Branch sweep') || host.textContent.includes('Flow run')
  );
  count += await clickLabels(host, [
    'More',
    'All events',
    'Raw',
    'Stages',
    'Workspace',
    'Tokens',
    'Context',
    'Evidence',
    'Memory',
    'Review changes',
    'Open editor',
    'Stop',
  ]);
  count += await lightInteract(host, 8);
  return count;
}

function exercisePulseTimelineBranches() {
  const malformedTool = '{"tool":"execute_command","command":"npm test"';
  const searchReplace =
    '<<<<<<< SEARCH\n:start_line:12\n-------\nconst a = 1;\nconst same = true;\n=======\nconst a = 2;\nconst same = true;\n>>>>>>> REPLACE';
  const unified = searchReplaceToUnified(searchReplace);
  const events = [
    null,
    {
      id: 'noise',
      event_type: 'agent.taskFocused',
      title: 'Noise',
      message: '',
      occurred_at: '2026-06-18T09:00:00.000Z',
    },
    {
      id: 'directive',
      event_type: 'agent.thought',
      message: 'Work only in the repository and use the tool call format.',
      occurred_at: '2026-06-18T09:01:00.000Z',
    },
    {
      id: 'json-message',
      event_type: 'agent.thought',
      message: JSON.stringify({ question: 'Continue?' }),
      occurred_at: '2026-06-18T09:02:00.000Z',
    },
    {
      id: 'array-noise',
      event_type: 'agent.thought',
      message: '[1,2,3]',
      occurred_at: '2026-06-18T09:03:00.000Z',
    },
    {
      id: 'hash-noise',
      event_type: 'agent.thought',
      message: 'abcdef1234567',
      occurred_at: '2026-06-18T09:04:00.000Z',
    },
    {
      id: 'todo',
      event_type: 'agent.thought',
      message: JSON.stringify({
        tool: 'update_todo_list',
        content: '- [x] Read pages\n- [ ] Add branch sweep\n- [~] Validate',
      }),
      occurred_at: '2026-06-18T09:05:00.000Z',
    },
    {
      id: 'read',
      event_type: 'agent.thought',
      message: JSON.stringify({
        tool: 'read_file',
        batchFiles: [
          { path: 'src/pages/interview/Sessions.jsx' },
          { path: 'src/pages/Pulse/PulseDashboard.jsx' },
        ],
      }),
      occurred_at: '2026-06-18T09:06:00.000Z',
    },
    {
      id: 'edit',
      event_type: 'agent.thought',
      message: JSON.stringify({ tool: 'apply_diff', path: 'src/lib/pulseTimeline.js', diff: unified }),
      occurred_at: '2026-06-18T09:07:00.000Z',
    },
    {
      id: 'command',
      event_type: 'agent.thought',
      message: JSON.stringify({ tool: 'execute_command', command: 'npm run test:e2e' }),
      occurred_at: '2026-06-18T09:08:00.000Z',
    },
    {
      id: 'mcp',
      event_type: 'agent.thought',
      message: JSON.stringify({ type: 'use_mcp_tool', toolName: 'github_pr_view' }),
      occurred_at: '2026-06-18T09:09:00.000Z',
    },
    {
      id: 'truncated-mcp',
      event_type: 'agent.thought',
      message: '{"type":"use_mcp_tool","toolName":"github_pr_view"',
      occurred_at: '2026-06-18T09:10:00.000Z',
    },
    {
      id: 'truncated-tool',
      event_type: 'agent.thought',
      message: malformedTool,
      occurred_at: '2026-06-18T09:11:00.000Z',
    },
    {
      id: 'warn',
      event_type: 'runner.requeued',
      title: 'Runner went down',
      message: 'timeout',
      status: 'failed',
      metadata: {
        files: ['src/lib/pulseTimeline.js', { path: 'src/pages/Pulse/PulseFlowRunDetail.jsx' }],
        files_total: 2,
        files_tag: 'context',
        details: ['status: failed', 'reason: timeout'],
      },
      occurred_at: '2026-06-18T09:12:00.000Z',
    },
    {
      id: 'done',
      event_type: 'session.completed',
      title: 'Pull request opened',
      message: 'complete',
      status: 'completed',
      occurred_at: '2026-06-18T09:13:00.000Z',
    },
  ].filter(Boolean);

  const merged = mergeTimelineEvents(events.slice(0, 3), events.slice(2));
  const summaries = events.map((event) => summarizeEvent(event)).filter(Boolean);
  const grouped = coalesceSteps(summaries);
  const pipeline = buildPipeline(merged);

  return {
    parsedTool: parseToolPayload(JSON.stringify({ tool: 'read_file', path: 'src/a.js' }))?.tool,
    parsedMcp: parseToolPayload('{"type":"use_mcp_tool","toolName":"repo.search"')?.toolName,
    nonTool: parseToolPayload('plain text') == null,
    stripped: stripFlowPreamble('SHARED FLOW MEMORY:\n\nActual task').includes('Actual task'),
    time: eventTimeLabel(events[0]),
    stats: diffStats(unified),
    unifiedIncludesHeader: unified.includes('@@ -12 +12 @@'),
    grouped: grouped.length,
    steps: pipeline.steps.length,
    filesRead: pipeline.filesRead.length,
    filesEdited: pipeline.filesEdited.length,
    commands: pipeline.commands.length,
    emptyMerge: mergeTimelineEvents([], []).length,
  };
}

export async function exerciseInterviewPulseBranchSweepCoverage() {
  installBrowserMocks();

  const scenarios = [
    {
      name: 'requisitions-filled',
      element: <Requisitions />,
      route: '/interview/requisitions',
      routePath: '/interview/requisitions',
      interact: driveRequisitions,
    },
    {
      name: 'requisitions-empty',
      element: <Requisitions />,
      route: '/interview/requisitions',
      routePath: '/interview/requisitions',
      interact: null,
    },
    {
      name: 'requisitions-loading',
      element: <Requisitions />,
      route: '/interview/requisitions',
      routePath: '/interview/requisitions',
      settle: 20,
      interact: null,
    },
    {
      name: 'candidates-filled',
      element: <Candidates />,
      route: '/interview/candidates',
      routePath: '/interview/candidates',
      interact: driveCandidates,
    },
    {
      name: 'candidates-empty',
      element: <Candidates />,
      route: '/interview/candidates',
      routePath: '/interview/candidates',
      interact: null,
    },
    {
      name: 'applications-missing-scores',
      element: <Applications />,
      route: '/interview/applications',
      routePath: '/interview/applications',
      interact: driveApplications,
    },
    {
      name: 'applications-error',
      element: <Applications />,
      route: '/interview/applications',
      routePath: '/interview/applications',
      interact: null,
    },
    {
      name: 'application-detail-full',
      element: <ApplicationDetail />,
      route: '/interview/applications/app-branch',
      routePath: '/interview/applications/:id',
      interact: driveApplicationDetail,
    },
    {
      name: 'application-detail-missing-scores',
      element: <ApplicationDetail />,
      route: '/interview/applications/app-missing-score',
      routePath: '/interview/applications/:id',
      interact: driveApplicationDetail,
    },
    {
      name: 'application-detail-error',
      element: <ApplicationDetail />,
      route: '/interview/applications/app-branch',
      routePath: '/interview/applications/:id',
      interact: driveApplicationDetail,
    },
    {
      name: 'sessions-mixed',
      element: <Sessions />,
      route: '/interview/sessions',
      routePath: '/interview/sessions',
      interact: driveSessions,
    },
    {
      name: 'sessions-empty',
      element: <Sessions />,
      route: '/interview/sessions',
      routePath: '/interview/sessions',
      interact: null,
    },
    {
      name: 'session-detail-scheduled',
      element: <SessionDetail />,
      route: '/interview/sessions/session-scheduled',
      routePath: '/interview/sessions/:id',
      settle: 220,
      interact: driveSessionDetail,
    },
    {
      name: 'session-detail-in-progress-missing-scores',
      element: <SessionDetail />,
      route: '/interview/sessions/session-in-progress',
      routePath: '/interview/sessions/:id',
      settle: 220,
      interact: driveSessionDetail,
    },
    {
      name: 'session-detail-completed',
      element: <SessionDetail />,
      route: '/interview/sessions/session-completed',
      routePath: '/interview/sessions/:id',
      settle: 220,
      interact: driveSessionDetail,
    },
    {
      name: 'session-detail-failed',
      element: <SessionDetail />,
      route: '/interview/sessions/session-failed',
      routePath: '/interview/sessions/:id',
      settle: 220,
      interact: driveSessionDetail,
    },
    {
      name: 'interview-settings-full',
      element: <InterviewSettings />,
      route: '/interview/settings',
      routePath: '/interview/settings',
      interact: driveInterviewSettings,
    },
    {
      name: 'interview-settings-empty-missing-scores',
      element: <InterviewSettings />,
      route: '/interview/settings',
      routePath: '/interview/settings',
      interact: driveInterviewSettings,
    },
    {
      name: 'pulse-dashboard-dense',
      element: <PulseDashboard />,
      route: '/pulse',
      routePath: '/pulse',
      settle: 240,
      interact: drivePulseDashboard,
    },
    {
      name: 'pulse-dashboard-empty',
      element: <PulseDashboard />,
      route: '/pulse',
      routePath: '/pulse',
      settle: 220,
      interact: drivePulseDashboard,
    },
    {
      name: 'pulse-dashboard-restricted',
      element: <PulseDashboard />,
      route: '/pulse',
      routePath: '/pulse',
      restricted: true,
      settle: 220,
      interact: drivePulseDashboard,
    },
    {
      name: 'pulse-session-completed-dense',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/pulse-pr-completed',
      routePath: '/pulse/sessions/:sessionId',
      settle: 260,
      interact: drivePulseSessionDetail,
    },
    {
      name: 'pulse-session-in-progress-dense',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/pulse-fix-in-progress',
      routePath: '/pulse/sessions/:sessionId',
      settle: 260,
      interact: drivePulseSessionDetail,
    },
    {
      name: 'pulse-session-failed',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/pulse-rca-failed',
      routePath: '/pulse/sessions/:sessionId',
      settle: 260,
      interact: drivePulseSessionDetail,
    },
    {
      name: 'pulse-session-no-timeline',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/pulse-fix-no-timeline',
      routePath: '/pulse/sessions/:sessionId',
      settle: 260,
      interact: drivePulseSessionDetail,
    },
    {
      name: 'pulse-flow-running-dense',
      element: <PulseFlowRunDetail />,
      route: '/pulse/flows/flow-branch/runs/run-branch-running',
      routePath: '/pulse/flows/:flowId/runs/:runId',
      settle: 320,
      interact: drivePulseFlowRunDetail,
    },
    {
      name: 'pulse-flow-completed-no-timeline',
      element: <PulseFlowRunDetail />,
      route: '/pulse/flows/flow-branch/runs/run-branch-complete',
      routePath: '/pulse/flows/:flowId/runs/:runId',
      settle: 320,
      interact: drivePulseFlowRunDetail,
    },
    {
      name: 'pulse-flow-failed',
      element: <PulseFlowRunDetail />,
      route: '/pulse/flows/flow-branch/runs/run-branch-failed',
      routePath: '/pulse/flows/:flowId/runs/:runId',
      settle: 320,
      interact: drivePulseFlowRunDetail,
    },
  ];

  const results = [];
  for (const scenario of scenarios) {
    results.push(await renderScenario(scenario));
  }

  const timeline = exercisePulseTimelineBranches();
  const failed = results.filter((result) => !result.ok);
  return {
    rendered: results.filter((result) => result.ok).length,
    interactions: results.reduce((sum, result) => sum + result.interactions, 0),
    timelineSteps: timeline.steps,
    timeline,
    failures: failed,
    capturedErrors: window.__interviewPulseBranchSweepErrors,
    scenarioNames: results.map((result) => result.name),
    coveredModules: [
      'src/pages/interview/SessionDetail.jsx',
      'src/pages/interview/Requisitions.jsx',
      'src/pages/interview/Candidates.jsx',
      'src/pages/interview/Applications.jsx',
      'src/pages/interview/Sessions.jsx',
      'src/pages/interview/ApplicationDetail.jsx',
      'src/pages/interview/InterviewSettings.jsx',
      'src/pages/Pulse/PulseDashboard.jsx',
      'src/pages/Pulse/PulseSessionDetail.jsx',
      'src/pages/Pulse/PulseFlowRunDetail.jsx',
      'src/lib/pulseTimeline.js',
    ],
  };
}
