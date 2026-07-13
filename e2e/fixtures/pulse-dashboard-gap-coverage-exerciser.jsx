/* global Element, Event, EventSource, MouseEvent, ResizeObserver, document, localStorage, window */

import React, { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import PulseDashboard from '/src/pages/Pulse/PulseDashboard.jsx';
import PulseSessionDetail from '/src/pages/Pulse/PulseSessionDetail.jsx';
import PulseFlowRunDetail from '/src/pages/Pulse/PulseFlowRunDetail.jsx';
import PulsePrReviewRunDetail from '/src/pages/Pulse/PulsePrReviewRunDetail.jsx';
import PulseRcaRunDetail from '/src/pages/Pulse/PulseRcaRunDetail.jsx';
import PulseAgent from '/src/pages/Pulse/agent/PulseAgent.jsx';
import PulseRepoManager from '/src/components/pulse/PulseRepoManager.jsx';

const wait = (ms = 50) => new Promise((resolve) => window.setTimeout(resolve, ms));
const textOf = (node = document.body) => node?.textContent || '';
let activeHost = null;

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch() {
    // The scenario summary records the error from the rendered fallback.
  }

  render() {
    if (this.state.error) {
      return <div data-pulse-gap-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function createStore() {
  const auth = {
    isAuthenticated: true,
    token: 'pulse-gap-coverage-token',
    refreshToken: 'pulse-gap-refresh-token',
    expiresAt: '2099-01-01T00:00:00.000Z',
    status: 'success',
    loading: false,
    error: null,
    user: {
      id: 'pulse-gap-user',
      email: 'pulse-gap@example.com',
      role: 'admin',
      groups: ['az_pulse_admin', 'aziron_engineering'],
    },
  };
  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: auth.token,
      refresh_token: auth.refreshToken,
      expires_at: auth.expiresAt,
      user: auth.user,
    })
  );
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(store);
  return store;
}

function Providers({ children, route = '/' }) {
  const store = useMemo(() => createStore(), []);
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      }),
    []
  );
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <CoverageBoundary>{children}</CoverageBoundary>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function installBrowserStubs() {
  window.open = window.open || (() => null);
  Element.prototype.scrollTo = Element.prototype.scrollTo || (() => {});
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  window.ResizeObserver =
    window.ResizeObserver ||
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  window.IntersectionObserver =
    window.IntersectionObserver ||
    class IntersectionObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

  class FakeEventSource {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.listeners = {};
      FakeEventSource.instances.push(this);
      window.setTimeout(() => {
        if (String(url).includes('/index/stream')) {
          this.emit(
            'index_log',
            JSON.stringify({
              id: `idx-${FakeEventSource.instances.length}`,
              step: 'parse',
              status: 'success',
              message: 'indexed coverage repo',
              metadata: { visible: 'yes', repo_path: '/tmp/hidden', tmpish: '/var/hidden' },
              occurred_at: '2026-06-18T12:01:00.000Z',
            })
          );
          this.emit('index_log', 'not-json');
          this.emit(
            'index_log',
            JSON.stringify({
              id: `done-${FakeEventSource.instances.length}`,
              step: 'complete',
              status: 'success',
              message: 'done',
              occurred_at: '2026-06-18T12:02:00.000Z',
            })
          );
        } else {
          this.emit('timeline', 'not-json');
          this.emit(
            'timeline',
            JSON.stringify({
              events: [
                {
                  id: `stream-${FakeEventSource.instances.length}`,
                  event_type: 'agent.message',
                  message: 'Streamed Pulse coverage event',
                  occurred_at: '2026-06-18T12:01:00.000Z',
                },
              ],
            })
          );
        }
      }, 30);
    }

    addEventListener(type, listener) {
      this.listeners[type] = this.listeners[type] || [];
      this.listeners[type].push(listener);
    }

    removeEventListener(type, listener) {
      this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== listener);
    }

    emit(type, data) {
      (this.listeners[type] || []).forEach((listener) => listener({ data }));
    }

    close() {
      this.readyState = 2;
      this.closed = true;
    }
  }
  FakeEventSource.instances = [];
  window.EventSource = FakeEventSource;
  window.__pulseGapEventSources = FakeEventSource.instances;
}

async function waitFor(predicate, timeout = 5000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (predicate()) return true;
    await wait(50);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function interactiveLabel(el) {
  return [
    el.textContent,
    el.getAttribute('aria-label'),
    el.getAttribute('title'),
    el.getAttribute('placeholder'),
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function searchRoots(root) {
  const roots = [root || activeHost || document.body];
  document
    .querySelectorAll('[data-radix-popper-content-wrapper], [data-radix-portal], [role="dialog"]')
    .forEach((node) => roots.push(node));
  return [...new Set(roots.filter(Boolean))];
}

function findInteractive(pattern, root) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'i');
  const selector = [
    'button',
    'a',
    '[role="button"]',
    '[role="tab"]',
    '[role="option"]',
    '[cmdk-item]',
  ].join(',');
  for (const candidateRoot of searchRoots(root)) {
    const match = Array.from(candidateRoot.querySelectorAll(selector)).find((el) =>
      re.test(interactiveLabel(el))
    );
    if (match) return match;
  }
  return null;
}

async function clickText(pattern, root) {
  const el = findInteractive(pattern, root);
  if (!el) return false;
  el.click();
  await wait(90);
  return true;
}

async function clickTitle(pattern, root) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'i');
  let el = null;
  for (const candidateRoot of searchRoots(root)) {
    el = Array.from(candidateRoot.querySelectorAll('[title],button,a')).find((node) =>
      re.test(interactiveLabel(node))
    );
    if (el) break;
  }
  if (!el) return false;
  el.click();
  await wait(90);
  return true;
}

async function fillInput(pattern, value, root) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'i');
  let input = null;
  for (const candidateRoot of searchRoots(root)) {
    input = Array.from(candidateRoot.querySelectorAll('input, textarea')).find((el) =>
      re.test(interactiveLabel(el))
    );
    if (input) break;
  }
  if (!input) return false;
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(input.constructor.prototype, 'value')?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(60);
  return true;
}

async function mount(element, route = '/') {
  const host = document.createElement('section');
  host.dataset.pulseGapCoverage = route;
  host.style.cssText =
    'position:relative;width:1380px;min-height:900px;background:white;color:black;padding:0;';
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(<Providers route={route}>{element}</Providers>);
  await wait(120);
  return {
    host,
    unmount: async () => {
      root.unmount();
      host.remove();
      document.querySelectorAll('[data-radix-popper-content-wrapper]').forEach((node) => node.remove());
      await wait(30);
    },
  };
}

async function withScenario(summary, name, element, route, interact) {
  summary.scenarios += 1;
  let mounted;
  try {
    mounted = await mount(element, route);
    activeHost = mounted.host;
    await waitFor(
      () => !mounted.host.querySelector('[data-pulse-gap-error]'),
      1000,
      `${name} boundary`
    );
    await interact(mounted.host);
    summary.rendered += 1;
  } catch (error) {
    summary.errors.push(`${name}: ${error?.message || String(error)}`);
  } finally {
    activeHost = null;
    await mounted?.unmount();
  }
}

function pulseRoutes(element) {
  return (
    <Routes>
      <Route path="/pulse" element={element} />
      <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
      <Route path="/pulse/flows/:flowId/runs/:runId" element={<PulseFlowRunDetail />} />
      <Route path="/pulse/agent/:sessionId" element={<PulseAgent />} />
      <Route path="*" element={element} />
    </Routes>
  );
}

const pipeline = {
  filesRead: ['src/pages/Pulse/PulseDashboard.jsx', 'src/components/pulse/PulseRepoManager.jsx'],
  filesEdited: ['src/pages/Pulse/PulseDashboard.jsx'],
  commands: [{ command: 'npm run test:e2e', time: '12:00:00 PM' }],
};

const rcaSession = {
  id: 'rca-direct',
  title: 'Direct RCA',
  session_type: 'rca',
  status: 'completed',
  repo_url: 'https://github.com/org/repo-a',
  metadata: {
    incident_url: 'https://github.com/org/repo-a/issues/77',
    llm_usage: { input_tokens: 1500, output_tokens: 300, cost_usd: 0.021, model: 'gpt-coverage' },
  },
};

const rcaOutput = {
  root_cause: 'Dashboard branches were not exercised by browser coverage.',
  impact_summary: 'Coverage stayed below the E2E gate.',
  recommended_fix: 'Render Pulse scenarios directly.',
  approval_status: 'approved',
  confidence: 'high',
  evidence_refs: {
    incident_url: 'https://github.com/org/repo-a/issues/77',
    context_files: ['src/pages/Pulse/PulseDashboard.jsx'],
  },
  contributing_factors: ['Drilldowns were unopened.', 'Repo manager actions were skipped.'],
};

const prSession = {
  id: 'pr-direct',
  title: 'Direct PR review',
  session_type: 'pr_review',
  status: 'completed',
  pr_url: 'https://github.com/org/repo-a/pull/42',
  pr_number: 42,
  metadata: {
    llm_usage: {
      input_tokens: 2500,
      output_tokens: 600,
      cost_usd: 0.034,
      model: 'gpt-coverage',
      provider: 'openai',
      requests: 2,
    },
  },
};

const prOutput = {
  verdict: 'request_changes',
  review_status: 'posted',
  posted_at: '2026-06-18T12:00:00.000Z',
  summary: 'A coverage finding should request changes. The rest of this text expands.',
  findings: {
    comment_mapping: {
      inline_comments_count: 2,
      suggested_changes_count: 1,
      fix_session_candidates: 1,
      skipped_count: 1,
    },
    comments: [
      {
        finding_id: 'critical-finding',
        severity: 'critical',
        body: 'Critical coverage branch is missing.',
        path: 'src/pages/Pulse/PulseDashboard.jsx',
        line: 383,
        fix_mode: 'fix_session',
      },
      {
        finding_id: 'info-finding',
        severity: 'info',
        body: 'Informational coverage note without a line.',
        path: '',
        fix_mode: 'none',
      },
    ],
  },
};

async function exerciseDashboard(summary) {
  await withScenario(summary, 'dashboard rich', pulseRoutes(<PulseDashboard />), '/pulse', async () => {
    await waitFor(() => textOf().includes('Aziron Pulse'), 7000, 'dashboard load');
    for (const label of [/Running/, /Completed/, /Cancelled/, /All/]) {
      if (await clickText(label)) summary.actions += 1;
    }
    for (const label of [/Open Inbox/, /PR Reviews/, /In Progress/, /RCAs/]) {
      if (await clickText(label)) summary.actions += 1;
    }
    if (await clickText(/Stop all/)) summary.actions += 1;
    if (await clickText(/Sync inbox/)) summary.actions += 1;
    if (await clickText(/List/)) summary.actions += 1;
    if (await clickText(/^Review$/)) summary.actions += 1;
    if (await clickText(/^RCA$/)) summary.actions += 1;
    if (await clickText(/^Fix$/)) summary.actions += 1;
    if (await clickText(/New Incident/)) summary.actions += 1;
    await fillInput(/Incident title/, 'Coverage incident');
    await fillInput(/org\/repo/, 'org/repo-a');
    await fillInput(/Source URL/, 'https://github.com/org/repo-a/issues/1');
    await fillInput(/Impact/, 'Impact text');
    if (await clickText(/Add Incident/)) summary.actions += 1;
    if (await clickText(/Manage Repos/)) summary.actions += 1;
    await wait(200);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
    await wait(120);
    summary.actions += 1;
  });
}

async function exerciseSessionRoutes(summary) {
  await withScenario(summary, 'session pr route', pulseRoutes(<PulseSessionDetail />), '/pulse/sessions/pr-session', async () => {
    await waitFor(() => textOf().includes('Coverage PR review'), 7000, 'pr session');
    if (await clickText(/More/)) summary.actions += 1;
    for (const label of [/Files/, /Tokens/, /Review/, /Findings/]) {
      if (await clickText(label)) summary.actions += 1;
    }
    if (await clickTitle(/Generate fix/)) summary.actions += 1;
    if (await clickText(/Re-run review/)) summary.actions += 1;
  });

  await withScenario(summary, 'session rca route', pulseRoutes(<PulseSessionDetail />), '/pulse/sessions/rca-session', async () => {
    await waitFor(() => textOf().includes('Coverage RCA session'), 7000, 'rca session');
    if (await clickText(/More/)) summary.actions += 1;
    for (const label of [/Context/, /Tokens/, /Report/, /Evidence/]) {
      if (await clickText(label)) summary.actions += 1;
    }
    if (await clickText(/Dispatch fix from this RCA/)) summary.actions += 1;
    if (await clickText(/Re-run RCA/)) summary.actions += 1;
  });

  await withScenario(summary, 'session fix route', pulseRoutes(<PulseSessionDetail />), '/pulse/sessions/fix-session', async () => {
    await waitFor(() => textOf().includes('Coverage fix session'), 7000, 'fix session');
    if (await clickText(/^Stop$/)) summary.actions += 1;
    if (await clickText(/^Workspace$/)) summary.actions += 1;
    if (await clickText(/Review changes/)) summary.actions += 1;
    if (await clickText(/Open editor/)) summary.actions += 1;
  });
}

async function exerciseFlowRun(summary) {
  await withScenario(summary, 'flow run detail', pulseRoutes(<PulseFlowRunDetail />), '/pulse/flows/flow-def/runs/flow-run-1', async () => {
    await waitFor(() => textOf().includes('Coverage flow run'), 7000, 'flow run');
    if (await clickText(/More/)) summary.actions += 1;
    for (const label of [/All events/, /Raw/, /Stages/]) {
      if (await clickText(label)) summary.actions += 1;
    }
    for (const label of [/Tokens/, /Context/, /Evidence/, /Memory/, /Workspace/]) {
      if (await clickText(label)) summary.actions += 1;
    }
    if (await clickText(/Review changes/)) summary.actions += 1;
    if (await clickText(/Open editor/)) summary.actions += 1;
    if (await clickText(/^Stop$/)) summary.actions += 1;
  });
}

async function exerciseStandaloneRails(summary) {
  const events = [
    { id: 'e1', event_type: 'session.created', title: 'Session created', occurred_at: '2026-06-18T10:00:00.000Z' },
    { id: 'e2', event_type: 'agent.message', message: 'Investigating the issue', occurred_at: '2026-06-18T10:01:00.000Z' },
  ];

  await withScenario(
    summary,
    'standalone rca output',
    <PulseRcaRunDetail
      session={rcaSession}
      sessionId="rca-direct"
      events={events}
      output={rcaOutput}
      contextBundles={[{ id: 'ctx', bundle_type: 'code', token_estimate: 1234, file_paths: pipeline.filesRead }]}
      evidenceItems={[{ id: 'ev', title: 'Focused spec', evidence_type: 'test', source: 'playwright', confidence: 'high', summary: 'Rendered rail.' }]}
      pipeline={pipeline}
      sessionActive={false}
    />,
    '/pulse/sessions/rca-direct',
    async () => {
      await waitFor(() => textOf().includes('Dashboard branches'), 3000, 'direct rca');
      if (await clickText(/More/)) summary.actions += 1;
      if (await clickText(/Dispatch fix from this RCA/)) summary.actions += 1;
      for (const label of [/Context/, /Tokens/, /Report/, /Evidence/]) {
        if (await clickText(label)) summary.actions += 1;
      }
    }
  );

  await withScenario(
    summary,
    'standalone rca active',
    <PulseRcaRunDetail
      session={{ ...rcaSession, status: 'running' }}
      sessionId="rca-active"
      events={events}
      output={null}
      contextBundles={[]}
      evidenceItems={[]}
      pipeline={{ filesRead: [], filesEdited: [], commands: [] }}
      sessionActive
    />,
    '/pulse/sessions/rca-active',
    async () => {
      await waitFor(() => textOf().includes('Investigating'), 3000, 'active rca');
      for (const label of [/Context/, /Tokens/, /Report/]) {
        if (await clickText(label)) summary.actions += 1;
      }
    }
  );

  await withScenario(
    summary,
    'standalone pr review',
    <PulsePrReviewRunDetail
      session={prSession}
      sessionId="pr-direct"
      events={events}
      output={prOutput}
      contextBundles={[{ id: 'ctx', file_paths: pipeline.filesRead }]}
      pipeline={pipeline}
      sessionActive={false}
      onGenerateFix={() => {
        summary.actions += 1;
      }}
      fixingFindingID=""
    />,
    '/pulse/sessions/pr-direct',
    async () => {
      await waitFor(() => textOf().includes('coverage finding'), 3000, 'direct pr');
      for (const label of [/Files/, /Tokens/, /Review/, /Findings/]) {
        if (await clickText(label)) summary.actions += 1;
      }
      if (await clickTitle(/Generate fix/)) summary.actions += 1;
    }
  );

  await withScenario(
    summary,
    'standalone pr empty approved',
    <PulsePrReviewRunDetail
      session={{ ...prSession, metadata: {} }}
      sessionId="pr-empty"
      events={[]}
      output={{ verdict: 'approve', review_status: 'draft', findings: { comments: [] } }}
      contextBundles={[]}
      pipeline={{ filesRead: [] }}
      sessionActive={false}
      onGenerateFix={() => {}}
      fixingFindingID=""
    />,
    '/pulse/sessions/pr-empty',
    async () => {
      await waitFor(() => textOf().includes('approved clean'), 3000, 'empty pr');
      for (const label of [/Files/, /Tokens/, /Review/]) {
        if (await clickText(label)) summary.actions += 1;
      }
    }
  );
}

async function exerciseAgent(summary) {
  await withScenario(summary, 'pulse agent active', pulseRoutes(<PulseAgent />), '/pulse/agent/agent-session', async () => {
    await waitFor(() => textOf().includes('Coverage agent run'), 7000, 'agent');
    await fillInput(/Steer the agent/, '  please continue  ');
    if (await clickText(/Send/)) summary.actions += 1;
    if (await clickText(/Stop/)) summary.actions += 1;
    await wait(150);
  });

  await withScenario(summary, 'pulse agent failed', pulseRoutes(<PulseAgent />), '/pulse/agent/agent-failed', async () => {
    await waitFor(() => textOf().includes('Failed agent run'), 7000, 'failed agent');
    await fillInput(/Steer the agent/, '   ');
    if (await clickText(/Send/)) summary.actions += 1;
  });
}

async function exerciseRepoManager(summary) {
  await withScenario(summary, 'repo manager', <PulseRepoManager onChanged={() => {}} />, '/pulse', async () => {
    await waitFor(() => textOf().includes('org/repo-a'), 7000, 'repo manager');
    if (await clickTitle(/Base branch/)) summary.actions += 1;
    await fillInput(/Search branches/, 'no-match');
    if (textOf().includes('No branches match')) summary.actions += 1;
    await fillInput(/Search branches/, 'release');
    if (await clickText(/release\/2026/)) summary.actions += 1;
    if (await clickTitle(/^Sync/)) summary.actions += 1;
    if (await clickTitle(/^Index/)) summary.actions += 1;
    await waitFor(() => textOf().includes('Index terminal'), 5000, 'index terminal');
    if (await clickText(/Index terminal/)) summary.actions += 1;
    if (await clickText(/Index terminal/)) summary.actions += 1;
    if (await clickText(/Add repos/)) summary.actions += 1;
    await fillInput(/Search repositories/, 'repo-c');
    if (await clickText(/^Add$/)) summary.actions += 1;
    await wait(250);
    if (await clickText(/Signals/)) summary.actions += 1;
    if (await clickText(/Approve/)) summary.actions += 1;
    if (await clickText(/Reject/)) summary.actions += 1;
    if (await clickText(/Linked/)) summary.actions += 1;
    if (await clickTitle(/Unlink from Pulse/)) summary.actions += 1;
    if (await clickText(/^Unlink$/)) summary.actions += 1;
  });
}

export async function exercisePulseDashboardGapCoverage() {
  installBrowserStubs();
  const summary = {
    scenarios: 0,
    rendered: 0,
    actions: 0,
    errors: [],
  };

  await exerciseDashboard(summary);
  await exerciseSessionRoutes(summary);
  await exerciseFlowRun(summary);
  await exerciseStandaloneRails(summary);
  await exerciseAgent(summary);
  await exerciseRepoManager(summary);

  return summary;
}
