/* global Element, Event, EventSource, HTMLAnchorElement, HTMLCanvasElement, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, ResizeObserver, document, localStorage, navigator, sessionStorage, window */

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

import InterviewSessionDetail from '/src/pages/interview/SessionDetail.jsx';
import InterviewSettings from '/src/pages/interview/InterviewSettings.jsx';
import PulseRepoManager from '/src/components/pulse/PulseRepoManager.jsx';
import CanvasStudio from '/src/pages/Canvas/CanvasStudio.jsx';
import ChatSlice from '/src/components/studio/ChatSlice.jsx';
import EnvironmentRail from '/src/components/studio/EnvironmentRail.jsx';
import SourceCatalogSheet from '/src/components/studio/SourceCatalogSheet.jsx';
import StudioPreview from '/src/components/studio/StudioPreview.jsx';
import KeySection from '/src/components/setting/api-key/KeySection.jsx';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};

const groups = [
  'admin',
  'az_pulse_admin',
  'az_pulse_user',
  'az_ta_admin',
  'az_ta_recruiter',
  'aziron_engineering',
  'finance',
];

function validToken() {
  const encode = (value) =>
    window
      .btoa(JSON.stringify(value))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    exp: Math.floor(Date.now() / 1000) + 24 * 3600,
    groups,
    user_id: 'coverage-user',
  })}.coverage`;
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
    window.__interviewPulseCanvasCoverageErrors.push(error?.message || String(error));
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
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

function installBrowserMocks() {
  window.__interviewPulseCanvasCoverageErrors = [];
  window.console = {
    ...window.console,
    error: () => {},
    warn: () => {},
  };

  window.open = () => null;
  window.confirm = () => true;
  window.prompt = () => 'https://teams.example/prompted';
  window.scrollTo = window.scrollTo || noop;
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;
  HTMLElement.prototype.scrollTo =
    HTMLElement.prototype.scrollTo ||
    function scrollTo(options = {}) {
      this.scrollTop = typeof options === 'object' ? options.top || 0 : 0;
    };
  HTMLElement.prototype.setPointerCapture = HTMLElement.prototype.setPointerCapture || noop;
  HTMLElement.prototype.releasePointerCapture = HTMLElement.prototype.releasePointerCapture || noop;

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

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) =>
    typeof nativeCreateObjectURL === 'function'
      ? nativeCreateObjectURL(blob)
      : `blob:interview-pulse-canvas-${blob?.size || 0}`;
  window.URL.revokeObjectURL = (url) => {
    if (typeof nativeRevokeObjectURL === 'function') nativeRevokeObjectURL(url);
  };
  HTMLAnchorElement.prototype.click = noop;

  const canvasGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
    return (
      canvasGetContext?.call(this, type, ...args) ||
      ({
        canvas: this,
        clearRect: noop,
        drawImage: noop,
        fillRect: noop,
        getImageData: () => ({ data: new Uint8ClampedArray(4) }),
        putImageData: noop,
        createImageData: () => [],
        setTransform: noop,
        save: noop,
        restore: noop,
        scale: noop,
        translate: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        closePath: noop,
        stroke: noop,
        fill: noop,
        measureText: () => ({ width: 20 }),
        arc: noop,
      })
    );
  };

  window.EventSource = class CoverageEventSource {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      window.setTimeout(() => this.onopen?.({ type: 'open' }), 0);
    }

    addEventListener(type, listener) {
      if (type === 'index_log') {
        window.setTimeout(() => listener({ data: '{"bad-json"' }), 0);
        window.setTimeout(
          () =>
            listener({
              data: JSON.stringify({
                id: `index-${Date.now()}`,
                step: 'complete',
                status: 'success',
                message: 'Indexed deterministic coverage repo',
                metadata: {
                  visible: 'kept',
                  repo_path: '/tmp/hidden',
                  repo_url: 'https://hidden.example/repo.git',
                },
                occurred_at: new Date().toISOString(),
              }),
            }),
          1
        );
      }
      if (type === 'timeline' || type === 'message') {
        window.setTimeout(
          () =>
            listener({
              data: JSON.stringify({
                events: [
                  {
                    id: 'timeline-1',
                    event_type: 'session.created',
                    title: 'Coverage session',
                    status: 'success',
                    occurred_at: new Date().toISOString(),
                  },
                ],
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
  localStorage.setItem('aziron:left-sidebar-open', 'false');
  sessionStorage.setItem('interview-pulse-canvas-deep-coverage', 'true');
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
  return Array.from(root.querySelectorAll('button, [role="button"], summary')).find((button) => {
    const text = textOf(button);
    return typeof matcher === 'string' ? text.includes(matcher) : matcher(button, text);
  });
}

function click(element) {
  if (!element || element.disabled || element.getAttribute('aria-disabled') === 'true') return false;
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

function pasteValue(element, value) {
  if (!element) return false;
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    configurable: true,
    value: {
      getData: () => value,
    },
  });
  element.dispatchEvent(event);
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

async function selectOptionByText(triggerRoot, triggerText, optionText) {
  if (!clickButton(triggerRoot, triggerText)) return false;
  await wait(20);
  return click(findButton(document.body, (_button, text) => text.includes(optionText)));
}

async function lightInteract(root, limit = 18) {
  let count = 0;
  const fields = Array.from(root.querySelectorAll('input, textarea')).slice(0, 16);
  for (const field of fields) {
    try {
      if (field.type === 'file') continue;
      if (field.type === 'checkbox' || field.type === 'radio') {
        if (click(field)) count += 1;
      } else if (!field.readOnly && !field.disabled) {
        setNativeValue(field, field.type === 'number' ? '42' : 'coverage');
        count += 1;
      }
    } catch {
      // Keep moving through best-effort interactions.
    }
  }

  const buttons = Array.from(root.querySelectorAll('button:not([disabled]), summary')).slice(
    0,
    limit
  );
  for (const button of buttons) {
    try {
      if (click(button)) count += 1;
      await wait(4);
    } catch {
      // Keep moving through best-effort interactions.
    }
  }
  return count;
}

async function renderScenario({
  name,
  element,
  route = '/',
  routePath = '*',
  settle = 90,
  interact = lightInteract,
  before,
  after,
}) {
  const host = document.createElement('div');
  host.dataset.coverageHost = name;
  host.style.width = '1440px';
  host.style.minHeight = '900px';
  document.body.appendChild(host);
  const root = createRoot(host);
  const result = { name, ok: true, interactions: 0, errors: [] };

  try {
    await before?.();
    root.render(
      <CoverageProviders route={route} routePath={routePath}>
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
    await after?.();
  }

  return result;
}

async function driveSessionDetail(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Candidate Room Link'));

  const safeButtons = [
    'Start Session',
    'Complete Session',
    'Edit schedule',
    'Generate candidate link',
    'Generate & email invite',
    'Also send Teams calendar invite',
    'Schedule / Update Teams',
    'Capture Consent',
    'Legacy Teams calling-bot',
    'Refresh',
    'Load Script',
    'Validate Bot',
    'Join Bot',
    'Leave Bot',
    'Fetch Transcript',
    'Generate Scorecard',
    'Re-interview',
  ];

  for (const label of safeButtons) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(35);
    }
  }

  for (const input of host.querySelectorAll('input, textarea')) {
    if (input.type === 'file') continue;
    if (input.type === 'datetime-local') {
      setNativeValue(input, '2026-06-21T09:30');
    } else if (input.type === 'number') {
      setNativeValue(input, '50');
    } else {
      setNativeValue(input, 'coverage updated value');
    }
    count += 1;
  }
  if (clickButton(host, 'Save changes')) {
    count += 1;
    await wait(30);
  }
  if (clickButton(document.body, 'Generate new link')) {
    count += 1;
    await wait(30);
  }
  if (clickButton(document.body, 'Restore version')) {
    count += 1;
    await wait(30);
  }
  return count;
}

async function driveInterviewSettings(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('ATS Connectors'));

  for (const label of ['Dry Run', 'Purge Expired', 'Validate', 'Preview Sync', 'Sync Data']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(35);
    }
  }

  if (clickButton(host, 'Configure')) {
    count += 1;
    await wait(30);
  }
  const baseUrl = host.querySelector('#greenhouse-base-url');
  const tokenEnv = host.querySelector('#greenhouse-auth-token-env');
  const webhook = host.querySelector('#greenhouse-webhook-secret-env');
  if (setNativeValue(baseUrl, 'https://greenhouse.example.com')) count += 1;
  if (setNativeValue(tokenEnv, 'TA_GREENHOUSE_TOKEN')) count += 1;
  if (setNativeValue(webhook, 'TA_GREENHOUSE_WEBHOOK')) count += 1;
  if (clickButton(host, 'Save')) {
    count += 1;
    await wait(45);
  }
  if (clickButton(host, 'Configure')) {
    count += 1;
    await wait(15);
  }
  if (clickButton(host, 'Cancel')) count += 1;
  return count;
}

async function drivePulseRepoManager(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('MsysTechnologiesllc/aziron-ui'));

  if (clickButton(host, 'Refresh')) {
    count += 1;
    await wait(30);
  }
  if (await selectOptionByText(host, 'develop', 'release/coverage')) {
    count += 1;
    await wait(30);
  }
  for (const title of [/^Sync/, /^Index/, /^Unlink from Pulse/]) {
    const button = Array.from(host.querySelectorAll('button')).find((node) =>
      title.test(node.getAttribute('title') || '')
    );
    if (click(button)) {
      count += 1;
      await wait(50);
    }
  }
  if (clickButton(document.body, 'Unlink')) {
    count += 1;
    await wait(30);
  }

  if (clickButton(host, 'Add repos')) {
    count += 1;
    await wait(35);
  }
  const search = host.querySelector('input[placeholder="Search repositories"]');
  if (setNativeValue(search, 'coverage-service')) count += 1;
  if (clickButton(host, (_button, text) => text === 'Add')) {
    count += 1;
    await wait(60);
  }

  if (clickButton(host, 'Signals')) {
    count += 1;
    await wait(35);
  }
  if (clickButton(host, 'Approve')) {
    count += 1;
    await wait(35);
  }
  if (clickButton(host, 'Reject')) {
    count += 1;
    await wait(35);
  }
  return count;
}

async function driveKeySectionTable(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('API Key'));

  const search = host.querySelector('input[placeholder="Search API Key"]');
  if (setNativeValue(search, 'Coverage')) count += 1;
  if (clickButton(host, 'Key Name')) count += 1;
  const selectAll = host.querySelector('button[aria-label="Select all"]');
  if (click(selectAll)) {
    count += 1;
    await wait(25);
  }
  if (clickButton(host, 'Delete Selected')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(document.body, 'Delete Selected')) {
    count += 1;
    await wait(30);
  }
  if (clickButton(host, 'Create API Key')) {
    count += 1;
    await wait(30);
  }
  return count;
}

async function driveKeySectionCreate(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Create API Key'));
  if (setNativeValue(host.querySelector('#api-key-name'), 'Browser Coverage Key')) count += 1;
  if (setNativeValue(host.querySelector('#api-key-description'), 'Created by browser coverage'))
    count += 1;
  if (await selectOptionByText(host, 'Choose provider', 'OpenAI')) {
    count += 1;
    await wait(30);
  }
  const secret = host.querySelector('#provider-api-key');
  if (pasteValue(secret, 'sk-browser-coverage')) {
    count += 1;
    await wait(80);
  }
  if (clickButton(host, 'Choose models')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(document.body, 'Select all models')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(host, 'Create API Key')) {
    count += 1;
    await wait(60);
  }
  if (clickButton(document.body, 'Copy')) {
    count += 1;
    await wait(10);
  }
  return count;
}

async function driveKeySectionEdit(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Update API Key'));
  if (setNativeValue(host.querySelector('#api-key-description'), 'Edited in browser coverage'))
    count += 1;
  if (setNativeValue(host.querySelector('#provider-api-key'), 'sk-edited-coverage')) count += 1;
  if (clickButton(host, 'Update API Key')) {
    count += 1;
    await wait(50);
  }
  return count;
}

async function driveKeySectionView(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Integration Key'));
  for (const label of ['Back to API Keys', 'Users', 'Activity Logs']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(25);
    }
  }
  return count;
}

async function driveEnvironmentRail(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Canvas workspace sections'));
  for (const label of ['Env', 'Changes', 'Versions', 'Sources', 'Memory', 'Usage', 'Actions']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(45);
    }
  }
  if (clickButton(host, 'Hide')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(host, 'Show')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(host, 'Stop session')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(document.body, 'Stop session')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(host, 'v2')) {
    count += 1;
    await wait(20);
  }
  if (clickButton(document.body, 'Restore version')) {
    count += 1;
    await wait(20);
  }
  return count;
}

async function driveCanvasStudio(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Coverage Canvas'));
  for (const label of ['Split', 'Preview', 'Chat', 'Coverage Canvas', 'Publish', 'Canvas']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(40);
    }
  }
  const nameInput = host.querySelector('input');
  if (nameInput) {
    setNativeValue(nameInput, 'Coverage Canvas Renamed');
    pressKey(nameInput, 'Enter');
    count += 1;
    await wait(45);
  }
  if (clickButton(document.body, 'Save & leave')) {
    count += 1;
    await wait(20);
  }
  return count;
}

async function driveStudioPreview(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Preview'));
  for (const button of host.querySelectorAll('button[title]')) {
    if (click(button)) {
      count += 1;
      await wait(25);
    }
  }
  if (clickButton(host, 'Reconnect')) {
    count += 1;
    await wait(30);
  }
  return count;
}

function SourceCatalogHarness({ summary }) {
  const [open, setOpen] = useState(true);
  const [saved, setSaved] = useState(0);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open source catalog
      </button>
      <SourceCatalogSheet
        open={open}
        onOpenChange={setOpen}
        onSave={async () => {
          setSaved((current) => current + 1);
          summary.interactions += 1;
        }}
      />
      <output data-testid="source-catalog-saved">{saved}</output>
    </div>
  );
}

async function driveSourceCatalog(host) {
  let count = 0;
  await waitFor(() => document.body.textContent.includes('Add a data source'));
  if (clickButton(document.body, 'Select')) {
    count += 1;
    await wait(80);
  }
  const account = Array.from(document.body.querySelectorAll('button')).find((button) =>
    /coverage@example.com|github/i.test(textOf(button))
  );
  if (click(account)) {
    count += 1;
    await wait(25);
  }
  const inputs = Array.from(document.body.querySelectorAll('input')).filter(
    (input) => !input.disabled
  );
  if (setNativeValue(inputs[0], 'github_issues_coverage')) count += 1;
  if (setNativeValue(inputs[1], '/repos/MsysTechnologiesllc/aziron-ui/issues')) count += 1;
  if (setNativeValue(inputs[2], 'items')) count += 1;
  if (clickButton(document.body, 'Add source')) {
    count += 1;
    await waitFor(() => host.querySelector('[data-testid="source-catalog-saved"]')?.textContent === '1');
  }
  if (clickButton(document.body, 'Back')) {
    count += 1;
    await wait(30);
  }
  const postgresRow = Array.from(document.body.querySelectorAll('div, button')).find((node) =>
    textOf(node).includes('PostgreSQL')
  );
  const postgresSelect = postgresRow
    ?.closest('.flex')
    ?.querySelector('button') || Array.from(document.body.querySelectorAll('button')).find((button) =>
      textOf(button) === 'Select'
    );
  if (click(postgresSelect)) {
    count += 1;
    await waitFor(() => document.body.textContent.includes('No connected PostgreSQL account'));
  }
  return count;
}

function ChatSliceHarness({ summary, mode = 'flat' }) {
  const [flowStatus, setFlowStatus] = useState(null);
  const [agentState, setAgentState] = useState('idle');
  const isFlow = mode === 'flow';

  return (
    <div>
      <ChatSlice
        sessionId={isFlow ? null : 'session-canvas-qa'}
        flowRunId={isFlow ? 'flow-run-canvas' : null}
        onFlowStatus={(status) => {
          setFlowStatus(status || '');
          summary.interactions += 1;
        }}
        onAgentState={(state) => {
          setAgentState(state);
          summary.interactions += 1;
        }}
        onTurnCompleted={() => {
          summary.interactions += 1;
        }}
        onFlowMetrics={() => {
          summary.interactions += 1;
        }}
        sessionStatus={isFlow ? 'running' : 'completed'}
        composerDisabled={false}
        emptyState={<div>Coverage empty state</div>}
        suggestions={isFlow ? [] : ['Add a filter chip', 'Publish the finished dashboard']}
        onSend={async () => {
          summary.interactions += 1;
          return isFlow ? { flow_run_id: 'flow-run-canvas' } : true;
        }}
      />
      <output data-testid="chat-slice-state">{`${agentState}:${flowStatus}`}</output>
    </div>
  );
}

async function driveChatSlice(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Canvas') || host.textContent.includes('Coverage empty state'));
  const canvasButton = findButton(host, (_button, text) => text.includes('Canvas'));
  if (click(canvasButton)) {
    count += 1;
    await wait(30);
  }
  const suggestion = Array.from(host.querySelectorAll('button')).find((button) =>
    /filter chip|finished dashboard/i.test(textOf(button))
  );
  if (click(suggestion)) {
    count += 1;
    await wait(40);
  }
  const textarea = host.querySelector('textarea');
  if (setNativeValue(textarea, 'Add deterministic browser coverage')) {
    count += 1;
    pressKey(textarea, 'Enter');
    count += 1;
    await wait(60);
  }
  return count;
}

function railElement(section, overrides = {}) {
  localStorage.setItem('canvas:railSection', section);
  localStorage.setItem('canvas:railCollapsed', '0');
  return (
    <div className="flex h-[760px]">
      <div className="flex-1" />
      <EnvironmentRail
        sessionId="session-canvas"
        flowRunId="flow-run-canvas"
        projectId="canvas-1"
        branchName="canvas-main"
        changesRefreshKey={1}
        appStatus={{
          ready: section !== 'env-paused',
          state: section === 'env-paused' ? 'paused' : 'ready',
          pod_name: section === 'env-local' ? 'local-bridge' : 'coverage-pod',
          runner: {
            status: 'ready',
            cpu_limit: 2,
            mem_mb: 2048,
            image: 'aziron/fusionx:coverage',
            registered_at: '2026-06-18T08:30:00.000Z',
          },
        }}
        flowMetrics={{
          totals: { tokensIn: 33000, tokensOut: 5200, cost: 1.38, stages: 4 },
          contextPeak: {
            maxPeak: 42000,
            pctOfWindow: 0.33,
            windowTokens: 128000,
            perStage: [
              { stage: 'intent', peakContext: 14000 },
              { stage: 'build', peakContext: 42000 },
            ],
          },
        }}
        onStop={noop}
        onRestore={noop}
        onResume={noop}
        onSourceConnected={() => true}
        {...overrides}
      />
    </div>
  );
}

export async function exerciseInterviewPulseCanvasDeepCoverage() {
  installBrowserMocks();

  const scenarios = [
    {
      name: 'session-detail-scheduled',
      element: <InterviewSessionDetail />,
      route: '/interview/sessions/session-scheduled',
      routePath: '/interview/sessions/:id',
      settle: 160,
      interact: driveSessionDetail,
    },
    {
      name: 'session-detail-live',
      element: <InterviewSessionDetail />,
      route: '/interview/sessions/session-live',
      routePath: '/interview/sessions/:id',
      settle: 160,
      interact: driveSessionDetail,
    },
    {
      name: 'session-detail-completed',
      element: <InterviewSessionDetail />,
      route: '/interview/sessions/session-completed',
      routePath: '/interview/sessions/:id',
      settle: 160,
      interact: driveSessionDetail,
    },
    {
      name: 'interview-settings',
      element: <InterviewSettings />,
      route: '/interview/settings',
      routePath: '/interview/settings',
      settle: 150,
      interact: driveInterviewSettings,
    },
    {
      name: 'pulse-repo-manager',
      element: <PulseRepoManager onChanged={noop} />,
      settle: 180,
      interact: drivePulseRepoManager,
    },
    {
      name: 'key-section-table',
      element: <KeySection />,
      route: '/settings/api-keys',
      routePath: '/settings/:tabName',
      settle: 160,
      interact: driveKeySectionTable,
    },
    {
      name: 'key-section-create',
      element: <KeySection />,
      route: '/settings/api-keys/create',
      routePath: '/settings/:tabName/:tabAction',
      settle: 160,
      interact: driveKeySectionCreate,
    },
    {
      name: 'key-section-edit',
      element: <KeySection />,
      route: '/settings/api-keys/edit/Coverage%20Provider',
      routePath: '/settings/:tabName/:tabAction/:tabSubAction',
      settle: 160,
      interact: driveKeySectionEdit,
    },
    {
      name: 'key-section-view',
      element: <KeySection />,
      route: '/settings/api-keys/view/Secondary%20Provider',
      routePath: '/settings/:tabName/:tabAction/:tabSubAction',
      settle: 160,
      interact: driveKeySectionView,
    },
    {
      name: 'canvas-studio',
      element: <CanvasStudio />,
      route: '/canvas/canvas-1?prompt=Build%20coverage%20dashboard',
      routePath: '/canvas/:projectId',
      settle: 260,
      interact: driveCanvasStudio,
    },
    {
      name: 'studio-preview-empty',
      element: <StudioPreview sessionId={null} appStatus={null} />,
      settle: 100,
      interact: driveStudioPreview,
    },
    {
      name: 'studio-preview-live',
      element: (
        <StudioPreview
          sessionId="session-canvas"
          appStatus={{ ready: true, state: 'ready', pod_name: 'coverage-pod', port: 5173 }}
          refreshKey={1}
        />
      ),
      settle: 180,
      interact: driveStudioPreview,
    },
    {
      name: 'studio-preview-paused',
      element: (
        <StudioPreview
          sessionId="session-paused"
          appStatus={{ ready: false, state: 'paused', pod_name: 'warm-pool' }}
          sessionEnded
          onResume={noop}
        />
      ),
      settle: 120,
      interact: driveStudioPreview,
    },
    {
      name: 'studio-preview-preparing',
      element: (
        <StudioPreview
          sessionId="session-preparing"
          appStatus={{ ready: false, state: 'preparing', pod_name: 'coverage-pod', port: 5173 }}
        />
      ),
      settle: 120,
      interact: driveStudioPreview,
    },
    {
      name: 'studio-preview-provisioning',
      element: (
        <StudioPreview
          sessionId="session-provisioning"
          appStatus={{ ready: false, state: 'starting', pod_name: 'warm-pool' }}
        />
      ),
      settle: 120,
      interact: driveStudioPreview,
    },
    {
      name: 'source-catalog-sheet',
      element: <SourceCatalogHarness summary={{ interactions: 0 }} />,
      settle: 150,
      interact: driveSourceCatalog,
    },
    {
      name: 'chat-slice-flat',
      element: <ChatSliceHarness summary={{ interactions: 0 }} mode="flat" />,
      settle: 180,
      interact: driveChatSlice,
    },
    {
      name: 'chat-slice-flow',
      element: <ChatSliceHarness summary={{ interactions: 0 }} mode="flow" />,
      settle: 220,
      interact: driveChatSlice,
    },
    {
      name: 'environment-rail-env',
      element: railElement('env'),
      settle: 170,
      interact: driveEnvironmentRail,
    },
    {
      name: 'environment-rail-versions',
      element: railElement('versions'),
      settle: 170,
      interact: driveEnvironmentRail,
    },
    {
      name: 'environment-rail-sources',
      element: railElement('sources'),
      settle: 170,
      interact: driveEnvironmentRail,
    },
    {
      name: 'environment-rail-memory',
      element: railElement('memory'),
      settle: 170,
      interact: driveEnvironmentRail,
    },
    {
      name: 'environment-rail-usage',
      element: railElement('usage'),
      settle: 170,
      interact: driveEnvironmentRail,
    },
    {
      name: 'environment-rail-actions',
      element: railElement('actions'),
      settle: 170,
      interact: driveEnvironmentRail,
    },
    {
      name: 'environment-rail-empty',
      element: railElement('changes', {
        sessionId: null,
        flowRunId: null,
        projectId: null,
        flowMetrics: null,
        appStatus: { ready: false, state: 'paused', pod_name: 'warm-pool' },
        sessionEnded: true,
      }),
      settle: 120,
      interact: driveEnvironmentRail,
    },
  ];

  const results = [];
  for (const scenario of scenarios) {
    results.push(await renderScenario(scenario));
  }

  const globalErrors = window.__interviewPulseCanvasCoverageErrors || [];
  const failed = results.filter((result) => !result.ok);
  return {
    rendered: results.filter((result) => result.ok).length,
    interactions: results.reduce((sum, result) => sum + result.interactions, 0),
    failures: [
      ...failed,
      ...globalErrors.map((message) => ({ name: 'global-boundary', errors: [message] })),
    ],
    scenarioNames: results.map((result) => result.name),
    coveredModules: [
      'src/pages/interview/SessionDetail.jsx',
      'src/pages/interview/InterviewSettings.jsx',
      'src/components/pulse/PulseRepoManager.jsx',
      'src/pages/Canvas/CanvasStudio.jsx',
      'src/components/studio/ChatSlice.jsx',
      'src/components/studio/EnvironmentRail.jsx',
      'src/components/studio/SourceCatalogSheet.jsx',
      'src/components/studio/StudioPreview.jsx',
      'src/components/setting/api-key/KeySection.jsx',
    ],
  };
}
