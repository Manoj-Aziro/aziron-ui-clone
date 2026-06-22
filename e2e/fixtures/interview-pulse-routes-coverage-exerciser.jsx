/* global AudioContext, Element, Event, HTMLAnchorElement, HTMLCanvasElement, HTMLElement, HTMLInputElement, HTMLMediaElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MediaStream, MouseEvent, ResizeObserver, TextEncoder, document, localStorage, navigator, sessionStorage, window */

import React, { Suspense, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';

import PulseRepoManager from '/src/components/pulse/PulseRepoManager.jsx';
import PulseDashboard from '/src/pages/Pulse/PulseDashboard.jsx';
import PulseFlowRunDetail from '/src/pages/Pulse/PulseFlowRunDetail.jsx';
import PulseSessionDetail from '/src/pages/Pulse/PulseSessionDetail.jsx';

import CandidateRoom from '/src/pages/interview/CandidateRoom.jsx';
import InterviewDashboard from '/src/pages/interview/InterviewDashboard.jsx';
import InterviewSettings from '/src/pages/interview/InterviewSettings.jsx';
import SessionDetail from '/src/pages/interview/SessionDetail.jsx';
import SessionLiveMonitor from '/src/pages/interview/SessionLiveMonitor.jsx';
import Sessions from '/src/pages/interview/Sessions.jsx';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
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
    user_id: 'routes-coverage-user',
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
    window.__interviewPulseRoutesCoverageErrors.push(error?.message || String(error));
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
        refreshToken: 'routes-refresh',
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: {
          id: 'routes-coverage-user',
          email: 'routes.coverage@example.com',
          name: 'Routes Coverage User',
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

function createMediaStream({ video = true, audio = false, displaySurface = 'monitor' } = {}) {
  const tracks = [];
  if (video && typeof HTMLCanvasElement !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    ctx?.fillRect?.(0, 0, 640, 480);
    const stream = canvas.captureStream?.(5);
    const track = stream?.getVideoTracks?.()[0];
    if (track) {
      track.getSettings = () => ({ width: 640, height: 480, displaySurface });
      tracks.push(track);
    }
  }
  if (audio && typeof AudioContext !== 'undefined') {
    try {
      const context = new AudioContext();
      const destination = context.createMediaStreamDestination();
      tracks.push(...destination.stream.getAudioTracks());
    } catch {
      // Audio is optional for coverage; the LiveKit hook has a visible error path.
    }
  }
  return typeof MediaStream !== 'undefined' ? new MediaStream(tracks) : { getTracks: () => tracks };
}

function installLiveKitMock() {
  window.__candidateLiveKitFactory__ = () => {
    const handlers = new Map();
    const data = (message, delay = 0) => {
      window.setTimeout(() => {
        const payload = new TextEncoder().encode(JSON.stringify(message));
        for (const [eventName, listeners] of handlers.entries()) {
          if (String(eventName).toLowerCase().includes('data')) {
            listeners.forEach((listener) => listener(payload));
          }
        }
      }, delay);
    };

    return {
      localParticipant: {
        publishTrack: async () => undefined,
      },
      on(eventName, listener) {
        const listeners = handlers.get(eventName) || [];
        listeners.push(listener);
        handlers.set(eventName, listeners);
        return this;
      },
      async connect() {
        data({ type: 'state', state: 'speaking' }, 20);
        data(
          {
            type: 'progress',
            question_index: 1,
            question_count: 3,
          },
          40
        );
        data(
          {
            type: 'transcript',
            role: 'interviewer',
            text: 'Describe how you would cover route branches.',
            final: true,
          },
          60
        );
        data(
          {
            type: 'transcript',
            role: 'candidate',
            text: 'I would mock media, auth, EventSource, and route responses.',
            final: true,
          },
          120
        );
        data({ type: 'state', state: 'listening' }, 180);
        data({ type: 'done' }, 1200);
      },
      disconnect() {
        handlers.clear();
      },
    };
  };
}

function installBrowserMocks() {
  window.__interviewPulseRoutesCoverageErrors = [];
  window.console = {
    ...window.console,
    error: () => {},
    warn: () => {},
  };

  window.open = () => null;
  window.confirm = () => true;
  window.prompt = () => 'https://teams.example/routes';
  window.scrollTo = window.scrollTo || noop;
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || noop;
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || noop;
  HTMLElement.prototype.scrollTo =
    HTMLElement.prototype.scrollTo ||
    function scrollTo(options = {}) {
      this.scrollTop = typeof options === 'object' ? options.top || 0 : 0;
    };

  if (HTMLMediaElement?.prototype) {
    HTMLMediaElement.prototype.play = HTMLMediaElement.prototype.play || (() => Promise.resolve());
  }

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
  navigator.mediaDevices.getUserMedia = async (constraints = {}) =>
    createMediaStream({
      video: Boolean(constraints.video),
      audio: Boolean(constraints.audio),
    });
  navigator.mediaDevices.getDisplayMedia = async () =>
    createMediaStream({ video: true, displaySurface: 'monitor' });
  navigator.mediaDevices.enumerateDevices = async () => [
    { kind: 'videoinput', label: 'Coverage Camera', deviceId: 'camera-routes' },
    { kind: 'audioinput', label: 'Coverage Microphone', deviceId: 'mic-routes' },
  ];

  try {
    Object.defineProperty(window.screen, 'isExtended', { configurable: true, value: true });
  } catch {
    // Some browsers keep screen descriptors locked.
  }

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) =>
    typeof nativeCreateObjectURL === 'function'
      ? nativeCreateObjectURL(blob)
      : `blob:interview-pulse-routes-${blob?.size || 0}`;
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
              data: JSON.stringify({
                events: [
                  {
                    id: `timeline-${type}`,
                    event_type: 'agent.thought',
                    title: 'Streamed route coverage event',
                    message: JSON.stringify({
                      tool: 'read_file',
                      path: 'src/pages/Pulse/PulseFlowRunDetail.jsx',
                    }),
                    status: 'success',
                    occurred_at: new Date().toISOString(),
                  },
                ],
              }),
            }),
          0
        );
      }
      if (type === 'index_log') {
        window.setTimeout(
          () =>
            listener({
              data: JSON.stringify({
                id: 'index-routes',
                step: 'complete',
                status: 'success',
                message: 'Indexed deterministic routes coverage repo',
                occurred_at: new Date().toISOString(),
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

  installLiveKitMock();

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: validToken(),
      refreshToken: 'routes-refresh',
      expiresAt: futureExpiry,
      user: {
        id: 'routes-coverage-user',
        email: 'routes.coverage@example.com',
        name: 'Routes Coverage User',
        role: 'admin',
        super_user: true,
        groups,
      },
    })
  );
  localStorage.setItem('aziron:left-sidebar-open', 'false');
  sessionStorage.setItem('interview-pulse-routes-coverage', 'true');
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

async function selectOptionByText(triggerRoot, triggerText, optionText) {
  if (!clickButton(triggerRoot, triggerText)) return false;
  await wait(25);
  return click(findButton(document.body, (_button, text) => text.includes(optionText)));
}

async function lightInteract(root, limit = 16) {
  let count = 0;
  const fields = Array.from(root.querySelectorAll('input, textarea, select')).slice(0, 16);
  for (const field of fields) {
    try {
      if (field.type === 'file') continue;
      if (field.type === 'checkbox' || field.type === 'radio') {
        if (click(field)) count += 1;
      } else if (field.tagName === 'SELECT') {
        field.value = field.options?.[1]?.value || field.options?.[0]?.value || '';
        field.dispatchEvent(new Event('change', { bubbles: true }));
        count += 1;
      } else if (!field.readOnly && !field.disabled) {
        setNativeValue(field, field.type === 'number' ? '42' : 'coverage');
        count += 1;
      }
    } catch {
      // Keep moving through best-effort branch exercise.
    }
  }

  const buttons = Array.from(root.querySelectorAll('button:not([disabled]), summary')).slice(
    0,
    limit
  );
  for (const button of buttons) {
    try {
      if (click(button)) count += 1;
      await wait(8);
    } catch {
      // Keep moving through best-effort branch exercise.
    }
  }
  return count;
}

async function renderScenario({
  name,
  element,
  route = '/',
  routePath = '*',
  settle = 120,
  interact = lightInteract,
}) {
  const host = document.createElement('div');
  host.dataset.coverageHost = name;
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
    await wait(10);
  }

  return result;
}

async function driveInterviewDashboard(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Talent Assurance'));
  for (const label of ['Preview Sync', 'Sync MNH Data', 'Refresh']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(80);
    }
  }
  return count + (await lightInteract(host, 5));
}

async function driveSessions(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Interview Sessions'));
  setNativeValue(host.querySelector('input[placeholder="Search candidate, role, type..."]'), 'Priya');
  count += 1;
  for (const label of [
    'Schedule Session',
    'Start',
    'Teams',
    'Consent',
    'Scorecard',
    'Monitor live',
    'Finish',
    'Cancel',
  ]) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(70);
    }
  }
  if (clickButton(host, 'Save')) {
    count += 1;
    await wait(80);
  }
  return count;
}

async function driveSessionDetail(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Candidate Room Link'));
  for (const label of [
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
    'Re-interview',
  ]) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(70);
    }
  }
  for (const input of host.querySelectorAll('input, textarea')) {
    if (input.type === 'file') continue;
    if (input.type === 'datetime-local') setNativeValue(input, '2026-06-21T09:30');
    else if (input.type === 'number') setNativeValue(input, '50');
    else setNativeValue(input, 'routes coverage update');
    count += 1;
  }
  if (clickButton(host, 'Save changes')) {
    count += 1;
    await wait(70);
  }
  if (clickButton(document.body, 'Generate new link')) {
    count += 1;
    await wait(70);
  }
  return count;
}

async function driveInterviewSettings(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('ATS Connectors'));
  for (const label of ['Dry Run', 'Purge Expired', 'Validate', 'Preview Sync', 'Sync Data']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(70);
    }
  }
  if (clickButton(host, 'Configure')) {
    count += 1;
    await wait(50);
  }
  setNativeValue(host.querySelector('#greenhouse-base-url'), 'https://greenhouse.example.com');
  setNativeValue(host.querySelector('#greenhouse-auth-token-env'), 'TA_GREENHOUSE_TOKEN');
  setNativeValue(host.querySelector('#greenhouse-webhook-secret-env'), 'TA_GREENHOUSE_WEBHOOK');
  count += 3;
  if (clickButton(host, 'Save')) {
    count += 1;
    await wait(80);
  }
  if (clickButton(host, 'Cancel')) count += 1;
  return count;
}

async function driveLiveMonitor(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Live Interview Monitor'));
  for (const label of ['Open session']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(30);
    }
  }
  return count + (await lightInteract(host, 4));
}

async function driveLiveMonitorError(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Synthetic live monitor load failure'));
  for (const label of ['Retry', 'Open session']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(40);
    }
  }
  return count;
}

async function driveCandidateRoom(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('AI Live Interview'));
  for (const label of ['Enable', 'Share']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(120);
    }
  }
  const consent = host.querySelector('input[type="checkbox"]');
  if (click(consent)) {
    count += 1;
    await wait(20);
  }
  if (clickButton(host, 'Join interview')) {
    count += 1;
    await waitFor(
      () => host.textContent.includes('Transcript live') || host.textContent.includes('AI Interviewer'),
      4000
    );
  }
  for (const label of ['Turn camera off', 'Turn camera back on', 'Hide captions', 'Progress']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(180);
    }
  }
  await wait(1900);
  return count;
}

async function drivePulseDashboard(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Pulse'));
  pressKey(window, 'k', { ctrlKey: true });
  count += 1;
  await wait(40);
  for (const label of ['Sync inbox', 'Stop all', 'Open Inbox', 'PR Reviews', 'In Progress', 'RCAs']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(80);
    }
  }
  return count + (await lightInteract(host, 8));
}

async function drivePulseSessionDetail(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Routes coverage'));
  for (const label of [
    'Re-run',
    'Stop',
    'Review changes',
    'Open editor',
    'Fix this finding',
    'Timeline',
    'Context',
    'Evidence',
  ]) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(80);
    }
  }
  return count + (await lightInteract(host, 6));
}

async function drivePulseFlowRunDetail(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('Routes coverage autonomous fix'));
  for (const label of [
    'More',
    'All events',
    'Raw',
    'Stages',
    'Tokens',
    'Context',
    'Evidence',
    'Memory',
    'Review changes',
    'Open editor',
    'Stop',
  ]) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(90);
    }
  }
  return count + (await lightInteract(host, 6));
}

async function drivePulseRepoManager(host) {
  let count = 0;
  await waitFor(() => host.textContent.includes('MsysTechnologiesllc/aziron-ui'));
  if (clickButton(host, 'Refresh')) {
    count += 1;
    await wait(80);
  }
  if (await selectOptionByText(host, 'develop', 'release/routes')) {
    count += 1;
    await wait(80);
  }
  for (const title of [/^Sync/, /^Index/, /^Unlink from Pulse/]) {
    const button = Array.from(host.querySelectorAll('button')).find((node) =>
      title.test(node.getAttribute('title') || '')
    );
    if (click(button)) {
      count += 1;
      await wait(100);
    }
  }
  if (clickButton(document.body, 'Unlink')) {
    count += 1;
    await wait(70);
  }
  if (clickButton(host, 'Add repos')) {
    count += 1;
    await wait(60);
  }
  setNativeValue(host.querySelector('input[placeholder="Search repositories"]'), 'aziron-ui');
  count += 1;
  if (clickButton(host, (_button, text) => text === 'Add')) {
    count += 1;
    await wait(100);
  }
  for (const label of ['Signals', 'Approve', 'Reject']) {
    if (clickButton(host, label)) {
      count += 1;
      await wait(80);
    }
  }
  return count;
}

export async function exerciseInterviewPulseRoutesCoverage() {
  installBrowserMocks();

  const scenarios = [
    {
      name: 'interview-dashboard',
      element: <InterviewDashboard />,
      route: '/interview',
      routePath: '/interview',
      interact: driveInterviewDashboard,
    },
    {
      name: 'interview-sessions',
      element: <Sessions />,
      route: '/interview/sessions',
      routePath: '/interview/sessions',
      interact: driveSessions,
    },
    {
      name: 'interview-session-detail',
      element: <SessionDetail />,
      route: '/interview/sessions/session-live',
      routePath: '/interview/sessions/:id',
      settle: 180,
      interact: driveSessionDetail,
    },
    {
      name: 'interview-settings',
      element: <InterviewSettings />,
      route: '/interview/settings',
      routePath: '/interview/settings',
      interact: driveInterviewSettings,
    },
    {
      name: 'session-live-monitor',
      element: <SessionLiveMonitor />,
      route: '/interview/sessions/session-live/monitor',
      routePath: '/interview/sessions/:id/monitor',
      interact: driveLiveMonitor,
    },
    {
      name: 'session-live-monitor-error',
      element: <SessionLiveMonitor />,
      route: '/interview/sessions/monitor-error/monitor',
      routePath: '/interview/sessions/:id/monitor',
      interact: driveLiveMonitorError,
    },
    {
      name: 'candidate-room-missing-token',
      element: <CandidateRoom />,
      route: '/interview/room/room-missing',
      routePath: '/interview/room/:sessionId',
      interact: null,
    },
    {
      name: 'candidate-room-join',
      element: <CandidateRoom />,
      route: '/interview/room/room-routes?t=room-token&singleScreen=0',
      routePath: '/interview/room/:sessionId',
      settle: 180,
      interact: driveCandidateRoom,
    },
    {
      name: 'pulse-dashboard',
      element: <PulseDashboard />,
      route: '/pulse',
      routePath: '/pulse',
      interact: drivePulseDashboard,
    },
    {
      name: 'pulse-session-detail',
      element: <PulseSessionDetail />,
      route: '/pulse/sessions/pulse-session-pr',
      routePath: '/pulse/sessions/:sessionId',
      settle: 180,
      interact: drivePulseSessionDetail,
    },
    {
      name: 'pulse-flow-run-detail',
      element: <PulseFlowRunDetail />,
      route: '/pulse/flows/flow-routes/runs/run-routes',
      routePath: '/pulse/flows/:flowId/runs/:runId',
      settle: 220,
      interact: drivePulseFlowRunDetail,
    },
    {
      name: 'pulse-repo-manager',
      element: <PulseRepoManager onChanged={noop} />,
      settle: 220,
      interact: drivePulseRepoManager,
    },
  ];

  const results = [];
  for (const scenario of scenarios) {
    results.push(await renderScenario(scenario));
  }

  const failed = results.filter((result) => !result.ok);
  return {
    rendered: results.filter((result) => result.ok).length,
    interactions: results.reduce((sum, result) => sum + result.interactions, 0),
    failures: failed,
    capturedErrors: window.__interviewPulseRoutesCoverageErrors,
    scenarioNames: results.map((result) => result.name),
    coveredModules: [
      'src/pages/interview/SessionDetail.jsx',
      'src/pages/interview/CandidateRoom.jsx',
      'src/pages/interview/InterviewSettings.jsx',
      'src/pages/interview/InterviewDashboard.jsx',
      'src/pages/interview/Sessions.jsx',
      'src/pages/interview/SessionLiveMonitor.jsx',
      'src/components/pulse/PulseRepoManager.jsx',
      'src/pages/Pulse/PulseSessionDetail.jsx',
      'src/pages/Pulse/PulseDashboard.jsx',
      'src/pages/Pulse/PulseFlowRunDetail.jsx',
    ],
  };
}
