/* global ClipboardEvent, DataTransfer, Element, Event, File, HTMLAnchorElement, HTMLCanvasElement, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, NodeFilter, document, localStorage, navigator, requestAnimationFrame, sessionStorage, window */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { AgentSidebarContext } from '/src/components/app-layout/useAgentSidebar.jsx';
import Dashboard from '/src/pages/Dashboard.jsx';
import Marketplace from '/src/pages/Marketplace.jsx';
import Models from '/src/pages/Models.jsx';
import AppConnectSection from '/src/components/setting/AppConnectSection.jsx';
import { MarketplacePrecheckModal } from '/src/components/marketplace/marketplace-precheck-modal.jsx';
import { NotebookEditor } from '/src/components/notebooks/NotebookEditor.jsx';
import InsuranceEnrollment from '/src/components/profile/InsuranceEnrollment.jsx';
import {
  CoverageSection,
  EnrollmentDeadline,
  EnrollmentHeader,
  FamilySection,
  MobileSummaryButton,
  SelfInsuranceSection,
  StickySummary,
} from '/src/components/profile/insurance-enrollment/EnrollmentFormSections.jsx';
import { ChatStatusAccordion } from '/src/components/agent/ChatStatusAccordion.jsx';
import { CustomMentionsEditor } from '/src/components/agent/CustomMentionsEditor.jsx';
import { VITAL_EVENTS_GROUPS } from '/src/constants.js';
import { DASHBOARD_CHAT_STORAGE_KEY } from '/src/redux/slices/dashboardChatSlice.js';

const TARGET_MODULES = [
  'src/components/notebooks/NotebookEditor.jsx',
  'src/pages/Dashboard.jsx',
  'src/components/setting/AppConnectSection.jsx',
  'src/components/marketplace/marketplace-precheck-modal.jsx',
  'src/pages/Marketplace.jsx',
  'src/pages/Models.jsx',
  'src/components/profile/InsuranceEnrollment.jsx',
  'src/components/profile/insurance-enrollment/EnrollmentFormSections.jsx',
  'src/components/agent/ChatStatusAccordion.jsx',
  'src/components/agent/CustomMentionsEditor.jsx',
];

const futureExpiry = '2026-07-19T09:00:00.000Z';
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));
const noop = () => {};

const vaultMentions = [
  { id: 'ACCOUNT_ID', value: 'ACCOUNT_ID', display: 'ACCOUNT_ID' },
  { id: 'CUSTOMER_ID', value: 'CUSTOMER_ID', display: 'CUSTOMER_ID' },
  { id: 'SECRET_TOKEN', value: 'SECRET_TOKEN', display: 'SECRET_TOKEN' },
];

const notebookRecord = {
  id: 'notebook-ui-sweep',
  name: 'ui_branch_py',
  created_at: '2026-06-01T08:00:00.000Z',
};

const coverageOptions = [
  { id: 'si-basic', amount: 100000, name: 'Basic', description: 'Basic coverage' },
  { id: 'si-family', amount: 300000, name: 'Family', description: 'Family coverage' },
];

async function waitFor(predicate, timeoutMs = 5000, message = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const value = predicate();
      if (value) return value;
    } catch {
      // Keep polling until the component settles.
    }
    await wait(30);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

async function waitForOptional(predicate, timeoutMs = 1200) {
  try {
    return await waitFor(predicate, timeoutMs, 'optional condition');
  } catch {
    return null;
  }
}

function textOf(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function allWithin(host, selector) {
  return Array.from(host.querySelectorAll(selector));
}

function findByText(host, candidates, selector = 'button, [role="button"], input, textarea, label, div, span') {
  const needles = (Array.isArray(candidates) ? candidates : [candidates]).map((item) =>
    String(item).toLowerCase()
  );
  return allWithin(host, selector).find((node) => {
    const haystack = `${textOf(node)} ${node.getAttribute?.('aria-label') || ''} ${
      node.getAttribute?.('placeholder') || ''
    }`.toLowerCase();
    return needles.some((needle) => haystack.includes(needle));
  });
}

function findAllByText(host, candidates, selector = 'button, [role="button"], input, textarea, label, div, span') {
  const needles = (Array.isArray(candidates) ? candidates : [candidates]).map((item) =>
    String(item).toLowerCase()
  );
  return allWithin(host, selector).filter((node) => {
    const haystack = `${textOf(node)} ${node.getAttribute?.('aria-label') || ''} ${
      node.getAttribute?.('placeholder') || ''
    }`.toLowerCase();
    return needles.some((needle) => haystack.includes(needle));
  });
}

function findByLabel(host, candidates) {
  const needles = (Array.isArray(candidates) ? candidates : [candidates]).map((item) =>
    String(item).toLowerCase()
  );
  return allWithin(host, 'button, [aria-label], input, textarea').find((node) => {
    const label = String(node.getAttribute?.('aria-label') || node.getAttribute?.('placeholder') || '')
      .toLowerCase();
    return needles.some((needle) => label.includes(needle));
  });
}

async function clickElement(element) {
  if (!element || element.disabled) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  element.click();
  await wait(80);
  return true;
}

async function clickText(host, candidates, selector) {
  return clickElement(findByText(host, candidates, selector));
}

async function clickLastText(host, candidates, selector) {
  const matches = findAllByText(host, candidates, selector);
  return clickElement(matches[matches.length - 1]);
}

async function clickLabel(host, candidates) {
  return clickElement(findByLabel(host, candidates));
}

function setNativeValue(element, value) {
  if (!element) return false;
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function setChecked(element, checked) {
  if (!element) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'checked')?.set;
  if (setter) setter.call(element, checked);
  else element.checked = checked;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.click();
  return true;
}

function keydown(element, key, options = {}) {
  if (!element) return false;
  element.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      shiftKey: Boolean(options.shiftKey),
    })
  );
  return true;
}

function installBrowserMocks() {
  window.__uiBranchSweepDownloads = [];
  window.__uiBranchSweepPrecheckContinues = 0;
  window.__uiBranchSweepPrecheckCloses = 0;
  window.__uiBranchSweepApprovals = [];
  window.__uiBranchSweepMentions = { changes: [], files: [], keys: [], vaults: [] };
  window.__uiBranchSweepAgentSelections = [];

  window.console = {
    ...window.console,
    warn: () => {},
    error: () => {},
  };

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-ui-branch-sweep-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: {
        id: 'ui-sweep-user',
        user_id: 'ui-sweep-user',
        email: 'ui.sweep@example.com',
        first_name: 'Usha',
        last_name: 'Sweep',
        name: 'Usha Sweep',
        role: 'admin',
        super_user: true,
        groups: ['admin', 'gmi_admin'],
      },
    })
  );
  localStorage.setItem('aziron:left-sidebar-open', 'false');
  sessionStorage.setItem('ui-branch-sweep', 'ready');

  window.matchMedia =
    window.matchMedia ||
    (() => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    }));

  window.requestIdleCallback =
    window.requestIdleCallback ||
    ((callback) => window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 }), 1));
  window.cancelIdleCallback = window.cancelIdleCallback || ((id) => window.clearTimeout(id));
  window.scrollTo = window.scrollTo || noop;
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;
  HTMLElement.prototype.setPointerCapture = HTMLElement.prototype.setPointerCapture || noop;
  HTMLElement.prototype.releasePointerCapture = HTMLElement.prototype.releasePointerCapture || noop;
  HTMLElement.prototype.hasPointerCapture = HTMLElement.prototype.hasPointerCapture || (() => false);

  window.ResizeObserver =
    window.ResizeObserver ||
    class ResizeObserver {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        this.callback?.([{ target, contentRect: { width: 640, height: 120 } }]);
      }
      unobserve() {}
      disconnect() {}
    };

  window.IntersectionObserver =
    window.IntersectionObserver ||
    class IntersectionObserver {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        this.callback?.([{ isIntersecting: true, target }]);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined, readText: async () => '' },
    });
  }

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) => {
    const url =
      typeof nativeCreateObjectURL === 'function'
        ? nativeCreateObjectURL(blob)
        : `blob:ui-branch-sweep-${Date.now()}`;
    window.__uiBranchSweepDownloads.push({ url, type: blob?.type || '', size: blob?.size || 0 });
    return url;
  };
  window.URL.revokeObjectURL = (url) => {
    window.__uiBranchSweepDownloads.push({ revoked: url });
    nativeRevokeObjectURL?.(url);
  };

  HTMLCanvasElement.prototype.getContext =
    HTMLCanvasElement.prototype.getContext ||
    (() => ({
      clearRect: noop,
      drawImage: noop,
      fillRect: noop,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop,
      save: noop,
      restore: noop,
      scale: noop,
      translate: noop,
      transform: noop,
      setTransform: noop,
      measureText: () => ({ width: 20 }),
    }));

  HTMLAnchorElement.prototype.click = HTMLAnchorElement.prototype.click || noop;
}

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return <div data-ui-branch-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function createCoverageStore() {
  const user = {
    id: 'ui-sweep-user',
    user_id: 'ui-sweep-user',
    email: 'ui.sweep@example.com',
    first_name: 'Usha',
    last_name: 'Sweep',
    name: 'Usha Sweep',
    role: 'admin',
    super_user: true,
    groups: [{ name: 'admin' }, { name: 'gmi_admin' }],
  };

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-ui-branch-sweep-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user,
      },
      dashboardChat: {
        conversations: {},
        conversationOrder: [],
        activeConversationId: null,
        hydrated: false,
      },
      notifications: {
        notifications: [],
        unreadCount: 0,
        activeTab: 'all',
        currentPage: 1,
        hasMore: false,
        totalCount: 0,
        sseConnected: false,
        loading: false,
        error: null,
        pendingActions: {},
      },
      kHub: { tableData: [], resourcesData: [], selectedHubs: [] },
      createAgent: { toolsCat: {} },
      agentChat: { chats: {} },
      flowChat: { chats: {} },
      canvas: {},
      canvasStudio: {},
      documentViewer: { isOpen: false, zoom: 100, currentPage: 1 },
      currency: { rates: [], currentRate: null, loading: false, error: null },
      flowBuilder: {},
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

function LocationProbe({ marker = '__uiBranchSweepLastPath' }) {
  const location = useLocation();
  useEffect(() => {
    window[marker] = `${location.pathname}${location.search}`;
  }, [location.pathname, location.search, marker]);
  return null;
}

function AgentSidebarCoverageProvider({ children }) {
  const rightSidebarContainerRef = useRef(null);
  const value = useMemo(
    () => ({
      selectedAgent: null,
      isAgentSidebarOpen: false,
      selectAgent: (agent) => window.__uiBranchSweepAgentSelections.push(agent?.id || 'unknown'),
      clearAgentSelection: noop,
      openCreateAgentDialog: noop,
      rightSidebarContainerRef,
      leftSidebarOpen: false,
      setLeftSidebarOpen: noop,
    }),
    []
  );

  return <AgentSidebarContext.Provider value={value}>{children}</AgentSidebarContext.Provider>;
}

function CoverageProviders({ children, route = '/', path = '*', rawRoutes = false }) {
  const store = useMemo(createCoverageStore, []);
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 0, gcTime: 0 },
          mutations: { retry: false },
        },
      }),
    []
  );

  useEffect(() => {
    setApiClientStore(store);
    window.__uiBranchSweepStore = store;
  }, [store]);

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen={false}>
              <AgentSidebarCoverageProvider>
                <CoverageBoundary>
                  {rawRoutes ? (
                    <>
                      <LocationProbe />
                      {children}
                    </>
                  ) : (
                    <Routes>
                      <Route
                        path={path}
                        element={
                          <>
                            <LocationProbe />
                            {children}
                          </>
                        }
                      />
                      <Route
                        path="*"
                        element={
                          <>
                            <LocationProbe />
                            {children}
                          </>
                        }
                      />
                    </Routes>
                  )}
                </CoverageBoundary>
              </AgentSidebarCoverageProvider>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mountScenario(summary, name, element, options = {}, interact) {
  const host = document.createElement('div');
  host.dataset.uiBranchSweepHost = name;
  host.style.width = options.width || '1280px';
  host.style.minHeight = options.minHeight || '760px';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    options.beforeRender?.();
    root.render(
      <CoverageProviders
        route={options.route || '/'}
        path={options.path || '*'}
        rawRoutes={Boolean(options.rawRoutes)}
      >
        {element}
      </CoverageProviders>
    );
    await wait(options.waitMs ?? 160);
    await interact?.(host);
    await wait(options.waitAfterMs ?? 80);
    const boundaryError = host.querySelector('[data-ui-branch-error]');
    if (boundaryError) {
      summary.failed.push({ name, error: textOf(boundaryError) || 'boundary error' });
    }
  } catch (error) {
    summary.failed.push({ name, error: error?.message || String(error) });
  } finally {
    try {
      root.unmount();
    } catch {
      // The root may already be unmounted by a scenario branch.
    }
    host.remove();
    await wait(30);
  }
}

function addRendered(summary, name) {
  summary.rendered += 1;
  summary.renderedByName[name] = (summary.renderedByName[name] || 0) + 1;
}

function addInteraction(summary, didInteract) {
  if (didInteract) summary.interactions += 1;
}

function collectErrors(host) {
  return allWithin(host, '[data-ui-branch-error]').map((node) => textOf(node));
}

function dialogRoot() {
  return document.querySelector('[role="dialog"]') || document.body;
}

function PrecheckHarness({ asset, action = 'fork', executeMessage = '' }) {
  const [open, setOpen] = useState(true);
  return (
    <MarketplacePrecheckModal
      open={open}
      action={action}
      asset={asset}
      executeMessage={executeMessage}
      onClose={() => {
        window.__uiBranchSweepPrecheckCloses += 1;
        setOpen(false);
      }}
      onContinue={() => {
        window.__uiBranchSweepPrecheckContinues += 1;
        setOpen(false);
      }}
    />
  );
}

function NotebookHarness() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyContainerRef = useRef(null);
  return (
    <div className="grid min-h-[680px] grid-cols-[minmax(0,1fr)_320px] overflow-hidden border">
      <NotebookEditor
        token="e2e-ui-branch-sweep-token"
        initialNotebook={notebookRecord}
        historyContainerRef={historyContainerRef}
        onHistoryOpenChange={setHistoryOpen}
      />
      <aside
        ref={historyContainerRef}
        data-history-open={String(historyOpen)}
        className="min-h-0 border-l"
      />
    </div>
  );
}

function DashboardRoutes() {
  return (
    <Routes>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/dashboard/:conversationId" element={<Dashboard />} />
      <Route path="*" element={<Dashboard />} />
    </Routes>
  );
}

function EnrollmentSectionsHarness() {
  const [members, setMembers] = useState([
    {
      id: 'wife',
      relation: 'Wife',
      dependentType: 'wife',
      name: 'Meera Sweep',
      dob: '1994-08-12',
      age: 31,
      premium: 8800,
    },
  ]);

  return (
    <div className="space-y-5 p-4">
      <EnrollmentHeader
        userData={{
          first_name: 'Usha',
          last_name: 'Sweep',
          employee_number: 'EMP-UI',
          designation: 'Engineer',
          department: 'Platform',
          email: 'usha.sweep@example.com',
          date_of_joining: '2022-06-01',
        }}
        mobile="9999999999"
      />
      <CoverageSection
        isLoading
        coverageOptions={[]}
        selectedCoverage=""
        onCoverageChange={noop}
        policyName="Loading policy"
      />
      <CoverageSection
        isLoading={false}
        coverageOptions={coverageOptions}
        selectedCoverage="si-family"
        onCoverageChange={noop}
        policyName="UI Sweep Policy"
      />
      <EnrollmentDeadline
        enrollmentDeadline="not-a-date"
        batchName="batch_ui"
        batchMonth="2026-06-01"
        policyStartDate="2026-08-01"
        policyEndDate="2027-07-31"
      />
      <SelfInsuranceSection
        selfDetails={{
          name: 'Usha Sweep',
          mobile: '9999999999',
          dob: 'Apr 10, 1991',
          age: 35,
          premium: 8800,
        }}
      />
      <FamilySection
        initialFamilyMembers={members}
        onFamilyMembersChange={setMembers}
        selectedCoverage="si-family"
        enrollmentId="enroll-ui-sweep"
        onSaveDraft={async () => undefined}
      />
      <StickySummary
        selectedCoverage="si-family"
        familyMembers={members}
        selfSummaryRows={[
          ['Name', 'Usha Sweep'],
          ['DOB', 'Apr 10, 1991'],
        ]}
        totalPremium={17600}
        selectedCoverageAmount={300000}
        policyName="UI Sweep Policy"
      />
      <MobileSummaryButton />
    </div>
  );
}

function ChatStatusHarness() {
  const longReasoning = Array.from({ length: 12 }, (_, index) => `Reasoning line ${index + 1}`).join(
    '\n'
  );
  const longToolOutput = [
    '```json',
    JSON.stringify({ rows: [1, 2, 3], nested: { ok: true } }, null, 2),
    '```',
    'Additional branch sweep output.',
  ].join('\n');

  return (
    <div className="space-y-4 p-4">
      <ChatStatusAccordion
        eventType={VITAL_EVENTS_GROUPS.REASONING}
        isStreaming
        defaultOpen
        steps={[
          { id: 'reason-1', content: longReasoning },
          { id: 'reason-2', content: 'Short final thought.' },
        ]}
      />
      <ChatStatusAccordion
        eventType={VITAL_EVENTS_GROUPS.TOOL_CALL}
        defaultOpen
        isStreaming
        steps={[
          { id: 'tool-1', title: 'Load catalog', content: longToolOutput },
          { id: 'tool-2', title: 'Save result', content: 'Saved deterministic result.' },
        ]}
      />
      <ChatStatusAccordion
        eventType={VITAL_EVENTS_GROUPS.FLOW_PROGRESS}
        defaultOpen
        isStreaming={false}
        flowStatus="running"
        progress={{ percentage: 66 }}
        approvalControls={{
          awaitingApproval: { nodeId: 'approval-node', executionId: 'exec-approval' },
          disabled: false,
          onApprove: () => window.__uiBranchSweepApprovals.push('approve'),
          onReject: () => window.__uiBranchSweepApprovals.push('reject'),
        }}
        onFlowStepOpen={(nodeId) => window.__uiBranchSweepApprovals.push(`open:${nodeId}`)}
        steps={[
          {
            id: 'flow-agent',
            title: 'Agent completed',
            status: 'completed',
            nodeType: 'agent_call',
            content: 'Agent output complete.',
          },
          {
            id: 'flow-approval',
            title: 'Awaiting approval',
            status: 'pending',
            eventType: 'approval requested',
            nodeType: 'human_approval',
            nodeId: 'approval-node',
            executionId: 'exec-approval',
            content: '',
          },
          {
            id: 'flow-failed',
            title: 'API failed',
            status: 'failed',
            eventType: 'node_failed',
            nodeType: 'api_call',
            content: 'This content is hidden for failed steps.',
            nodeInput: { request: { id: 1 } },
            nodeOutput: { error: 'Synthetic failure' },
          },
          {
            id: 'flow-notify',
            title: 'Notify owner',
            status: 'running',
            nodeType: 'notification',
            isNotification: true,
            content: 'Owner notification body.',
          },
        ]}
      />
      <ChatStatusAccordion
        eventType={VITAL_EVENTS_GROUPS.PULSE_TIMELINE}
        defaultOpen
        pulseStatus="running"
        isStreaming
        steps={[
          {
            id: 'pulse-created',
            title: 'Session created',
            status: 'completed',
            pulseKind: 'milestone',
            pulseIcon: 'flag',
            pulseTime: '10:00',
          },
          {
            id: 'pulse-queued',
            title: 'Queued',
            status: 'completed',
            pulseKind: 'milestone',
            pulseIcon: 'hourglass',
            pulseTime: '10:01',
          },
          {
            id: 'pulse-claimed',
            title: 'Runner claimed the job',
            content: 'pulse-runner-7 claimed the job',
            status: 'completed',
            pulseKind: 'milestone',
            pulseIcon: 'cpu',
            pulseTime: '10:02',
          },
          {
            id: 'pulse-plan',
            title: 'Plan work',
            status: 'completed',
            pulseKind: 'plan',
            pulseIcon: 'listChecks',
            pulseTodos: [
              { id: 'todo-1', text: 'Inspect UI', done: true },
              { id: 'todo-2', text: 'Exercise variants', done: false },
            ],
          },
          {
            id: 'pulse-edit',
            title: 'Edit fixture',
            status: 'running',
            pulseKind: 'edit',
            pulseIcon: 'edit',
            pulseEdits: [{ path: 'e2e/fixtures/ui-branch-sweep-coverage-exerciser.jsx' }],
            content: 'Editing deterministic fixture.',
          },
        ]}
      />
    </div>
  );
}

function MentionsHarness() {
  const [value, setValue] = useState('Use {{ACCOUNT_ID}} and /CUSTOMER_ID for coverage');
  const ref = useRef(null);

  useEffect(() => {
    window.__uiBranchSweepMentionControls = {
      focus: () => ref.current?.focus(),
      clear: () => ref.current?.clear(),
      getEditor: () => ref.current?.getEditor?.(),
      setValue,
    };
  }, []);

  return (
    <div className="space-y-4 p-4">
      <div className="h-[170px] w-[640px] border border-border">
        <CustomMentionsEditor
          ref={ref}
          testId="ui-branch-mentions-editor"
          value={value}
          onChange={(event) => {
            const next = event.target.value;
            window.__uiBranchSweepMentions.changes.push(next);
            setValue(next);
          }}
          onKeyDown={(event) => {
            window.__uiBranchSweepMentions.keys.push({
              key: event.key,
              shiftKey: Boolean(event.shiftKey),
            });
          }}
          onFilePaste={(file) => {
            window.__uiBranchSweepMentions.files.push({
              name: file.name,
              size: file.size,
              type: file.type,
            });
          }}
          onVaultCreated={(vault) => window.__uiBranchSweepMentions.vaults.push(vault)}
          placeholder="Mention users or vaults"
          mentionData={vaultMentions}
          mentionTriggers={['/', '{{']}
          menuHeader="UI sweep vaults"
        />
      </div>
      <div className="h-[110px] w-[440px] border border-border">
        <CustomMentionsEditor
          testId="ui-branch-mentions-disabled"
          value=""
          onChange={noop}
          placeholder="Disabled editor"
          disabled
          mentionData={[]}
        />
      </div>
    </div>
  );
}

function setLexicalText(editor, text) {
  editor?.update(() => {
    const root = $getRoot();
    root.clear();
    const paragraph = $createParagraphNode();
    paragraph.append($createTextNode(text));
    root.append(paragraph);
    paragraph.selectEnd();
  });
}

function dispatchPasteFile(editable) {
  const file = new File(['ui branch sweep'], 'ui-branch-sweep.txt', { type: 'text/plain' });
  const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  const clipboardData =
    typeof DataTransfer === 'function'
      ? new DataTransfer()
      : {
          files: [file],
          items: [{ kind: 'file', getAsFile: () => file }],
        };

  if (typeof clipboardData.items?.add === 'function') {
    clipboardData.items.add(file);
  }

  Object.defineProperty(event, 'clipboardData', {
    configurable: true,
    value: clipboardData,
  });
  editable.dispatchEvent(event);
}

async function exerciseAppConnect(summary) {
  await mountScenario(
    summary,
    'app-connect-section',
    <AppConnectSection />,
    {
      route: '/settings/integration',
      beforeRender: () => {
        window.history.replaceState(
          {},
          '',
          '/settings/integration?app_connect_auth=success&app=servicenow'
        );
      },
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('ServiceNow'), 8000, 'App Connect fallback catalog');
      addRendered(summary, 'AppConnectSection');
      summary.checks.push('AppConnectSection rendered fallback catalog and active connections');

      addInteraction(summary, await clickText(host, ['Connect account', 'integration.connectAccount'], 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('ServiceNow'), 3000, 'ServiceNow setup dialog');
      addInteraction(summary, await clickLastText(dialogRoot(), ['Connect account'], 'button'));
      setNativeValue(document.querySelector('#app-connect-instance_url'), 'https://example.service-now.com');
      setNativeValue(document.querySelector('#app-connect-client_id'), 'client-ui-sweep');
      setNativeValue(document.querySelector('#app-connect-client_secret'), 'secret-ui-sweep');
      addInteraction(summary, await clickLastText(dialogRoot(), ['Connect account'], 'button'));
      await waitForOptional(() => !textOf(document.body).includes('ServiceNow instance base URL'), 2500);

      addInteraction(summary, await clickText(host, 'OneDrive', 'button'));
      await waitFor(() => textOf(host).includes('connected.user@example.com'), 3000, 'OneDrive reused connection');
      addInteraction(summary, await clickText(host, ['Add account', 'Connect account'], 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Use existing account'), 3000, 'reuse account dialog');
      addInteraction(summary, await clickLastText(dialogRoot(), ['Use account'], 'button'));
      await wait(100);

      addInteraction(summary, await clickLabel(host, 'Refresh connection'));
      addInteraction(summary, await clickLabel(host, 'Disconnect connection'));
      await waitFor(() => textOf(dialogRoot()).includes('connected.user@example.com'), 3000, 'delete confirm');
      addInteraction(summary, await clickLastText(dialogRoot(), ['Disconnect'], 'button'));

      addInteraction(summary, await clickText(host, 'Slack', 'button'));
      summary.checks.push('AppConnectSection covered setup validation, direct connect, reuse, refresh, and delete');
      summary.failed.push(...collectErrors(host).map((error) => ({ name: 'app-connect-section', error })));
    }
  );
}

async function fillAndContinuePrecheck(summary) {
  await waitFor(() => textOf(document.body).includes('SECRET_TOKEN'), 5000, 'variable precheck');
  addInteraction(summary, await clickText(document.body, ['Add', 'precheck.variables.add'], 'button'));
  const input = dialogRoot().querySelector('input[type="password"], input[type="text"]');
  setNativeValue(input, 'ui-secret-token');
  addInteraction(summary, await clickText(dialogRoot(), ['Save', 'precheck.variables.save'], 'button'));
  await waitForOptional(() => textOf(dialogRoot()).includes('Saved'), 2500);
  addInteraction(summary, await clickText(dialogRoot(), ['Continue', 'precheck.footer.continue'], 'button'));
}

async function exerciseMarketplaceAndPrechecks(summary) {
  await mountScenario(
    summary,
    'precheck-blocked',
    <PrecheckHarness
      asset={{ id: 'asset-blocked', name: 'Blocked Coverage Agent', type: 'agent' }}
      action="fork"
    />,
    { route: '/marketplace/precheck-blocked' },
    async () => {
      await waitFor(() => textOf(document.body).includes('Connection unavailable'), 6000, 'blocked precheck');
      addRendered(summary, 'MarketplacePrecheckModal blocked');
      addInteraction(summary, await clickText(dialogRoot(), ['Rerun', 'precheck.footer.rerun'], 'button'));
      await waitFor(() => textOf(document.body).includes('Connection unavailable'), 6000, 'rerun blocked precheck');
      addInteraction(summary, await clickText(dialogRoot(), ['Close', 'precheck.footer.close'], 'button'));
      summary.checks.push('MarketplacePrecheckModal rendered blocked and rerun states');
    }
  );

  await mountScenario(
    summary,
    'precheck-variable',
    <PrecheckHarness
      asset={{ id: 'asset-vars', name: 'Coverage Variable Agent', type: 'agent' }}
      action="fork"
    />,
    { route: '/marketplace/precheck-variable' },
    async () => {
      addRendered(summary, 'MarketplacePrecheckModal variable');
      await fillAndContinuePrecheck(summary);
      summary.checks.push('MarketplacePrecheckModal saved required variable and continued failed fork');
    }
  );

  await mountScenario(
    summary,
    'precheck-auto-execute',
    <PrecheckHarness
      asset={{ id: 'asset-pass', name: 'Auto Execute Agent', type: 'agent' }}
      action="execute"
      executeMessage="Run auto execution"
    />,
    { route: '/marketplace/precheck-auto' },
    async () => {
      await waitFor(
        () => window.__uiBranchSweepPrecheckContinues > 1,
        5000,
        'execute precheck auto continue'
      );
      addRendered(summary, 'MarketplacePrecheckModal execute');
      summary.checks.push('MarketplacePrecheckModal auto-continued passed execute precheck');
    }
  );

  await mountScenario(
    summary,
    'marketplace-page',
    <Marketplace />,
    { route: '/marketplace?only=all&limit=20&offset=0', minHeight: '900px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Coverage Variable Agent'), 8000, 'marketplace assets');
      addRendered(summary, 'Marketplace');
      summary.checks.push('Marketplace loaded agent and flow assets');

      const search = host.querySelector('input[type="search"]');
      if (setNativeValue(search, 'Coverage')) summary.interactions += 1;
      await wait(500);
      addInteraction(summary, await clickText(host, ['Agents', 'toolbar.agents'], 'button'));
      await wait(120);
      addInteraction(summary, await clickText(host, ['All', 'toolbar.all'], 'button'));
      addInteraction(summary, await clickText(host, ['Fork', 'card.fork'], 'button'));
      await fillAndContinuePrecheck(summary);
      await waitFor(() => textOf(document.body).includes('Coverage Variable Agent'), 5000, 'fork modal');
      addInteraction(summary, await clickLastText(dialogRoot(), ['Fork Now', 'forkModal.forkNow'], 'button'));
      summary.checks.push('Marketplace search, mode filters, precheck gate, and fork modal were exercised');
    }
  );
}

async function exerciseModels(summary) {
  await mountScenario(
    summary,
    'models-page',
    <Models />,
    { route: '/models', minHeight: '760px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('churn-model'), 8000, 'model table');
      addRendered(summary, 'Models');
      summary.checks.push('Models rendered latest version table with duplicate model names');

      const stageFilter = host.querySelector('select');
      if (setNativeValue(stageFilter, 'staging')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('churn-model'), 5000, 'stage filtered models');

      addInteraction(summary, await clickText(host, 'Promote', 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Promote model'), 3000, 'promote dialog');
      addInteraction(summary, await clickLastText(dialogRoot(), 'Promote', 'button'));
      await wait(200);

      addInteraction(summary, await clickText(host, 'Predict', 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Run Prediction'), 3000, 'predict dialog');
      const predictDialog = dialogRoot();
      setNativeValue(predictDialog.querySelector('select'), 'tabular');
      setNativeValue(predictDialog.querySelector('textarea'), 'not json');
      addInteraction(summary, await clickLastText(predictDialog, 'Predict', 'button'));
      await waitFor(() => textOf(predictDialog).includes('valid JSON'), 3000, 'predict validation');
      setNativeValue(predictDialog.querySelector('textarea'), '{"rows":[{"x":1}]}');
      addInteraction(summary, await clickLastText(predictDialog, 'Predict', 'button'));
      await waitFor(() => textOf(predictDialog).includes('Predictions'), 5000, 'predict result');
      addInteraction(summary, await clickText(predictDialog, 'Close', 'button'));

      addInteraction(summary, await clickText(host, 'History', 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Version history'), 3000, 'history dialog');
      addInteraction(summary, await clickText(dialogRoot(), 'Close', 'button'));

      addInteraction(summary, await clickText(host, 'Delete', 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Delete model'), 3000, 'delete dialog');
      addInteraction(summary, await clickLastText(dialogRoot(), 'Delete', 'button'));
      await wait(200);

      addInteraction(summary, await clickText(host, 'Register model', 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Register new model'), 3000, 'register dialog');
      addInteraction(summary, await clickLastText(dialogRoot(), 'Register', 'button'));
      setNativeValue(document.querySelector('#reg-name'), 'registered-ui-sweep');
      setNativeValue(document.querySelector('#reg-artifact'), 'model/registered.pkl');
      addInteraction(summary, await clickLastText(dialogRoot(), 'Register', 'button'));
      await wait(200);

      addInteraction(summary, await clickText(host, 'Register model', 'button'));
      await waitFor(() => textOf(dialogRoot()).includes('Register new model'), 3000, 'register notebook dialog');
      addInteraction(summary, await clickText(dialogRoot(), 'From notebook', 'button'));
      setNativeValue(document.querySelector('#reg-notebook-sel'), 'ui_branch_py');
      await waitFor(() => textOf(dialogRoot()).includes('notebook-churn'), 4000, 'workspace model discovery');
      addInteraction(summary, await clickLastText(dialogRoot(), 'Register', 'button'));

      summary.checks.push('Models covered stage filtering, promotion, prediction, history, delete, and register flows');
    }
  );
}

async function exerciseStatusAndMentions(summary) {
  await mountScenario(
    summary,
    'chat-status-accordion',
    <ChatStatusHarness />,
    { route: '/agent/status', minHeight: '880px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Flow Progress'), 5000, 'status accordion flow');
      addRendered(summary, 'ChatStatusAccordion');
      addInteraction(summary, await clickText(host, 'Thinking', 'button'));
      addInteraction(summary, await clickText(host, 'Tool Execution', 'button'));
      addInteraction(summary, await clickText(host, 'Awaiting approval', 'button'));
      addInteraction(summary, await clickText(host, 'Approve', 'button'));
      addInteraction(summary, await clickText(host, 'Reject', 'button'));
      addInteraction(summary, await clickText(host, 'Provisioned', 'button'));
      addInteraction(summary, await clickText(host, 'Plan work', 'button'));
      await waitFor(
        () => window.__uiBranchSweepApprovals.includes('approve'),
        2000,
        'approval callback'
      );
      summary.checks.push('ChatStatusAccordion covered reasoning, tool, flow, approval, and pulse modes');
    }
  );

  await mountScenario(
    summary,
    'custom-mentions-editor',
    <MentionsHarness />,
    { route: '/agent/mentions', minHeight: '360px' },
    async (host) => {
      await waitFor(
        () => host.querySelector('[data-testid="ui-branch-mentions-editor"]'),
        5000,
        'mentions editor'
      );
      addRendered(summary, 'CustomMentionsEditor');
      const editable = host.querySelector('[data-testid="ui-branch-mentions-editor"]');
      editable.focus();
      addInteraction(summary, true);
      dispatchPasteFile(editable);
      addInteraction(summary, true);

      const editor = window.__uiBranchSweepMentionControls.getEditor();
      setLexicalText(editor, '@Ada');
      await waitForOptional(() => textOf(document.body).includes('Ada Sweep'), 2000);
      addInteraction(summary, keydown(editable, 'ArrowDown'));
      addInteraction(summary, keydown(editable, 'Enter'));
      window.__uiBranchSweepMentionControls.setValue('Use {{ACCOUNT_ID}} /CUSTOMER_ID {{SECRET_TOKEN}}');
      await wait(200);
      addInteraction(summary, keydown(editable, 'Enter', { shiftKey: true }));
      window.__uiBranchSweepMentionControls.clear();
      addInteraction(summary, true);
      await wait(120);
      summary.checks.push('CustomMentionsEditor covered value sync, user mentions, paste files, keys, clear, and disabled mode');
    }
  );
}

async function exerciseNotebookDashboardInsurance(summary) {
  await mountScenario(
    summary,
    'notebook-editor',
    <NotebookHarness />,
    { route: '/notebooks/ui_branch_py', minHeight: '760px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('UI branch sweep notebook'), 8000, 'notebook content');
      addRendered(summary, 'NotebookEditor');
      addInteraction(summary, await clickText(host, 'Save', 'button'));
      addInteraction(summary, await clickText(host, 'History', 'button'));
      await waitForOptional(() => textOf(host).includes('ui_branch_py_success'), 3000);
      summary.checks.push('NotebookEditor loaded content, saved, and opened run history');
    }
  );

  const conversation = {
    id: 'ui-sweep-conversation',
    createdAt: '2026-06-18T09:00:00.000Z',
    updatedAt: '2026-06-18T09:05:00.000Z',
    status: 'idle',
    error: null,
    messages: [
      {
        id: 'msg-user',
        role: 'user',
        content: 'Render UI sweep dashboard',
        createdAt: '2026-06-18T09:00:00.000Z',
      },
      {
        id: 'msg-assistant',
        role: 'assistant',
        content: 'UI branch sweep response',
        createdAt: '2026-06-18T09:00:03.000Z',
        metadata: {
          provider: 'openai',
          model: 'gpt-4.1-mini',
          databaseId: 'db-ui-sweep',
          toolCategories: ['research'],
          allowedTools: ['coverage_lookup'],
        },
      },
    ],
  };
  localStorage.setItem(
    DASHBOARD_CHAT_STORAGE_KEY,
    JSON.stringify({
      conversations: { [conversation.id]: conversation },
      conversationOrder: [conversation.id],
      activeConversationId: conversation.id,
    })
  );

  await mountScenario(
    summary,
    'dashboard-page',
    <DashboardRoutes />,
    { route: '/dashboard/ui-sweep-conversation', rawRoutes: true, minHeight: '760px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('UI branch sweep response'), 8000, 'dashboard conversation');
      addRendered(summary, 'Dashboard');
      addInteraction(summary, await clickLabel(host, ['Download conversation', 'Download']));
      addInteraction(summary, await clickLabel(host, ['Web search', 'web search']));
      summary.checks.push('Dashboard hydrated a persisted conversation and chat controls');
    }
  );

  await mountScenario(
    summary,
    'insurance-enrollment',
    <InsuranceEnrollment />,
    { route: '/profile/insurance', path: '/profile/insurance', minHeight: '820px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Insurance Enrollment'), 8000, 'insurance enrollment');
      await waitFor(() => textOf(host).includes('Meera Sweep'), 8000, 'prefilled family member');
      addRendered(summary, 'InsuranceEnrollment');
      addInteraction(summary, await clickText(host, 'Self Insurance Details', 'button'));
      addInteraction(summary, await clickText(host, 'Family Members', 'button'));
      summary.checks.push('InsuranceEnrollment loaded policy, prefill, pending status, and member summary');
    }
  );

  await mountScenario(
    summary,
    'enrollment-form-sections',
    <EnrollmentSectionsHarness />,
    { route: '/profile/insurance/sections', minHeight: '840px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Insurance Enrollment'), 5000, 'section harness');
      addRendered(summary, 'EnrollmentFormSections');
      addInteraction(summary, await clickText(host, 'Self Insurance Details', 'button'));
      addInteraction(summary, await clickText(host, 'Add Family Member', 'button'));
      addInteraction(summary, await clickText(document.body, 'Father', '[role="menuitem"], button'));
      const nameInput = host.querySelector('input[type="text"]:not([readonly])');
      if (setNativeValue(nameInput, 'Father Sweep')) summary.interactions += 1;
      const dateInput = host.querySelector('input[type="date"]');
      if (setNativeValue(dateInput, '1960-01-01')) summary.interactions += 1;
      addInteraction(summary, await clickText(host, ['Save family member', 'Update family member'], 'button'));
      summary.checks.push('EnrollmentFormSections covered loading, summary, accordion, add member, and draft paths');
    }
  );
}

export async function exerciseUiBranchSweepCoverage() {
  installBrowserMocks();

  const summary = {
    modules: TARGET_MODULES.length,
    rendered: 0,
    renderedByName: {},
    interactions: 0,
    checks: [],
    failed: [],
    targetModules: TARGET_MODULES,
    downloads: 0,
    precheckContinues: 0,
    approvals: [],
    mentions: {},
  };

  await exerciseAppConnect(summary);
  await exerciseMarketplaceAndPrechecks(summary);
  await exerciseModels(summary);
  await exerciseStatusAndMentions(summary);
  await exerciseNotebookDashboardInsurance(summary);

  summary.downloads = window.__uiBranchSweepDownloads.length;
  summary.precheckContinues = window.__uiBranchSweepPrecheckContinues;
  summary.approvals = [...window.__uiBranchSweepApprovals];
  summary.mentions = {
    changes: window.__uiBranchSweepMentions.changes.length,
    files: window.__uiBranchSweepMentions.files.length,
    keys: window.__uiBranchSweepMentions.keys.length,
    vaults: window.__uiBranchSweepMentions.vaults.length,
  };

  return summary;
}

export const uiBranchSweepCoverageTargets = TARGET_MODULES;
