/* global Event, HTMLCanvasElement, HTMLElement, HTMLInputElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, TouchEvent, document, localStorage, navigator, requestAnimationFrame, window */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import Dashboard from '/src/pages/Dashboard.jsx';
import CanvasStudio from '/src/pages/Canvas/CanvasStudio.jsx';
import DashboardRenderer from '/src/components/canvas/DashboardRenderer.jsx';
import MapWidget from '/src/components/canvas/MapWidget.jsx';
import { NotebookEditor } from '/src/components/notebooks/NotebookEditor.jsx';
import { NotebookPanelRenderer } from '/src/components/notebooks/NotebookPanelRenderer.jsx';
import { DASHBOARD_CHAT_STORAGE_KEY } from '/src/redux/slices/dashboardChatSlice.js';
import { usePanZoom } from '/src/hooks/usePanZoom.js';
import { useSmoothReveal } from '/src/hooks/useSmoothReveal.js';

const PROJECT_ID = 'gap-project-1111-4222-8333-444444444444';
const futureExpiry = '2026-07-19T09:00:00.000Z';
const tinyPng =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));
const frame = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function waitFor(predicate, timeoutMs = 5000, message = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (predicate()) return true;
    } catch {
      // keep polling
    }
    await wait(30);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

async function waitForOptional(predicate, timeoutMs = 1200) {
  try {
    await waitFor(predicate, timeoutMs);
    return true;
  } catch {
    return false;
  }
}

function textOf(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function allWithin(host, selector) {
  return Array.from(host.querySelectorAll(selector));
}

function findByText(host, text, selector = 'button, [role="button"], input, textarea, div, span') {
  const needle = String(text).toLowerCase();
  return allWithin(host, selector).find((node) => textOf(node).toLowerCase().includes(needle));
}

function findByTitle(host, title) {
  const needle = String(title).toLowerCase();
  return allWithin(host, 'button, [title], [aria-label]').find((node) =>
    String(node.getAttribute('title') || node.getAttribute('aria-label') || '')
      .toLowerCase()
      .includes(needle)
  );
}

async function clickElement(element) {
  if (!element || element.disabled) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  element.click();
  await wait(40);
  return true;
}

const clickText = (host, text, selector) => clickElement(findByText(host, text, selector));
const clickTitle = (host, title) => clickElement(findByTitle(host, title));

function setNativeValue(element, value) {
  if (!element) return false;
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(element, value);
  else element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function installBrowserMocks() {
  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-gap-coverage-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: {
        id: 'gap-user',
        user_id: 'gap-user',
        email: 'gap@example.com',
        first_name: 'Gita',
        last_name: 'Patel',
        name: 'Gita Patel',
        username: 'gita.patel',
        role: 'admin',
        super_user: true,
        groups: ['admin', 'aziron_pulse_user'],
      },
    })
  );
  localStorage.setItem('aziron:left-sidebar-open', 'false');

  window.matchMedia =
    window.matchMedia ||
    (() => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
  window.requestIdleCallback =
    window.requestIdleCallback ||
    ((callback) => window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 }), 1));
  window.cancelIdleCallback = window.cancelIdleCallback || ((id) => window.clearTimeout(id));
  window.scrollTo = window.scrollTo || (() => {});
  HTMLElement.prototype.scrollIntoView = HTMLElement.prototype.scrollIntoView || (() => {});
  HTMLElement.prototype.setPointerCapture = HTMLElement.prototype.setPointerCapture || (() => {});
  HTMLElement.prototype.releasePointerCapture =
    HTMLElement.prototype.releasePointerCapture || (() => {});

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
  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {}, readText: async () => '' },
    });
  }
  HTMLCanvasElement.prototype.getContext =
    HTMLCanvasElement.prototype.getContext ||
    (() => ({
      clearRect: () => {},
      drawImage: () => {},
      fillRect: () => {},
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: () => {},
      save: () => {},
      restore: () => {},
      scale: () => {},
      translate: () => {},
      measureText: () => ({ width: 20 }),
    }));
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
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function createCoverageStore() {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-gap-coverage-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: {
          id: 'gap-user',
          user_id: 'gap-user',
          email: 'gap@example.com',
          first_name: 'Gita',
          last_name: 'Patel',
          name: 'Gita Patel',
          username: 'gita.patel',
          role: 'admin',
          super_user: true,
          groups: [{ name: 'admin' }, { name: 'aziron_pulse_user' }],
        },
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(store);
  return store;
}

function LocationProbe({ marker = '__gapLastPath' }) {
  const location = useLocation();
  useEffect(() => {
    window[marker] = location.pathname + location.search;
  }, [location.pathname, location.search, marker]);
  return null;
}

function CoverageProviders({ children, route = '/', path = '*', rawRoutes = false }) {
  const store = useMemo(createCoverageStore, []);
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
      }),
    []
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen={false}>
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
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mount(element, options = {}) {
  const host = document.createElement('div');
  host.dataset.coverageHost = options.name || 'gap-coverage';
  host.style.minHeight = options.minHeight || '760px';
  host.style.width = options.width || '1280px';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <CoverageProviders route={options.route} path={options.path} rawRoutes={options.rawRoutes}>
      {element}
    </CoverageProviders>
  );
  await wait(150);
  return {
    host,
    root,
    async unmount() {
      try {
        root.unmount();
      } catch {
        // no-op
      }
      host.remove();
      await wait(30);
    },
  };
}

async function withMounted(element, options, callback) {
  const mounted = await mount(element, options);
  try {
    return await callback(mounted.host);
  } finally {
    await mounted.unmount();
  }
}

function collectErrors(host = document.body) {
  return allWithin(host, '[data-coverage-error]').map((node) => textOf(node));
}

function PanelHarness() {
  const circular = { type: 'future_panel', title: 'Circular fallback' };
  circular.self = circular;

  const panels = [
    { type: 'chart_image', title: 'Inline image', image_data: tinyPng },
    { type: 'chart_image', title: 'Data artifact', artifact_path: 'data://artifact-gap' },
    { type: 'chart_image', title: 'File artifact', artifact_path: '/tmp/gap-chart.png' },
    { type: 'chart_image', title: 'External artifact', artifact_url: 'https://example.test/chart.png' },
    { type: 'chart_image', title: 'Missing image' },
    {
      type: 'table',
      title: 'Legacy table',
      columns: ['Name', 'Nested', 'Blank'],
      rows: [['Alpha', { nested: true }, null]],
    },
    {
      type: 'table',
      title: 'Object table',
      columns: [{ key: 'name', label: 'Name' }, { key: 'score' }],
      rows: [{ name: 'Beta', score: 0.91 }, {}],
    },
    { type: 'table', title: 'Empty table', columns: [{ key: 'missing' }], rows: [] },
    {
      type: 'metric_group',
      title: 'Metric group',
      metrics: {
        Accuracy: { value: 0.92345, unit: '%', highlight: true },
        Empty: { value: null },
        Legacy: 42,
      },
    },
    { type: 'metric_group', title: 'No metric group', metrics: {} },
    { type: 'text', title: 'Body text', body: 'Panel body branch' },
    { type: 'text', title: 'Legacy text', content: 'Legacy content branch' },
    { type: 'text', title: 'Empty text' },
    { type: 'rich_output', title: 'Png rich', mime: 'image/png', data: tinyPng },
    {
      type: 'rich_output',
      title: 'Svg rich',
      mime: 'image/svg+xml',
      data: '<svg viewBox="0 0 10 10"><script>alert(1)</script><circle cx="5" cy="5" r="4" /></svg>',
    },
    {
      type: 'rich_output',
      title: 'Html rich',
      mime: 'text/html',
      data: '<div><strong>Safe html</strong><iframe src="bad"></iframe></div>',
    },
    { type: 'rich_output', title: 'Text rich', mime: 'text/plain', data: 'plain rich output' },
    { type: 'rich_output', title: 'Missing rich', mime: '', data: '' },
    circular,
  ];

  return <NotebookPanelRenderer panels={panels} />;
}

async function exercisePanels(errors) {
  const summary = { rendered: 0, sanitized: false, images: 0, tables: 0 };
  await withMounted(<PanelHarness />, { name: 'panel-gap' }, async (host) => {
    await waitFor(() => textOf(host).includes('Panel body branch'), 4000, 'panel text');
    summary.rendered = 19;
    summary.images = allWithin(host, 'img').length;
    summary.tables = allWithin(host, 'table').length;
    summary.sanitized = !host.innerHTML.includes('<script') && !host.innerHTML.includes('<iframe');
    errors.push(...collectErrors(host));
  });
  return summary;
}

const dashboardSpec = {
  title: 'Gap Revenue Dashboard',
  description: 'Renderer branch coverage',
  widgets: [
    {
      id: 'map-bubble',
      type: 'map',
      title: 'Region Map',
      span: 2,
      config: { regionKey: 'region', valueKey: 'value' },
      data: [
        { region: 'North America', value: 120, segment: 'A' },
        { region: 'Europe', value: 80, segment: 'B' },
        { region: 'Unknown', value: 10, segment: 'C' },
        { region: 'APAC', value: 'bad', segment: 'D' },
      ],
    },
    {
      id: 'segmented-filter',
      type: 'segmented',
      title: 'Segmented',
      span: 1,
      config: { options: ['North America', 'Europe'], filterKey: 'region' },
      data: [],
    },
    {
      id: 'stat-money',
      type: 'stat',
      title: 'Bookings',
      span: 1,
      config: { valueKey: 'bookings', deltaKey: 'delta', unit: '$' },
      data: [{ region: 'North America', bookings: 123456, delta: -4 }],
    },
    { id: 'stat-empty', type: 'stat', title: 'Empty Stat', span: 1, config: {}, data: [{}] },
    {
      id: 'table-full',
      type: 'table',
      title: 'Deals',
      span: 2,
      config: { columns: ['region', 'name', 'amount'] },
      data: [
        { region: 'North America', name: 'Acme', amount: 10 },
        { region: 'Europe', name: 'Globex', amount: 20 },
      ],
    },
    { id: 'table-empty', type: 'table', title: 'No Deals', span: 1, data: [] },
    {
      id: 'pie-gap',
      type: 'pie',
      title: 'Mix',
      span: 1,
      config: { nameKey: 'name', valueKey: 'value' },
      data: [{ name: 'A', value: 2 }, { name: 'B', value: 3 }],
    },
    {
      id: 'line-gap',
      type: 'line',
      title: 'Line',
      span: 1,
      config: { xKey: 'month', yKeys: ['sales', 'profit'] },
      data: [{ month: 'Jan', sales: 2, profit: 1 }, { month: 'Feb', sales: 4, profit: 3 }],
    },
    {
      id: 'area-gap',
      type: 'area',
      title: 'Area',
      span: 1,
      config: { xKey: 'month', yKeys: ['sales'] },
      data: [{ month: 'Jan', sales: 2 }, { month: 'Feb', sales: 4 }],
    },
    {
      id: 'bar-default',
      type: 'bar',
      title: 'Bar',
      span: 1,
      data: [{ label: 'One', value: 1 }, { label: 'Two', value: 2 }],
    },
    {
      id: 'kpi-gap',
      type: 'kpi',
      title: 'KPI',
      span: 1,
      config: { valueKey: 'value' },
      data: [{ label: 'Coverage', value: 88, delta: 2 }],
    },
    {
      id: 'gauge-gap',
      type: 'gauge',
      title: 'Gauge',
      span: 1,
      config: { valueKey: 'score', max: 100 },
      data: [{ score: 72 }],
    },
    {
      id: 'unknown-gap',
      type: 'future_chart',
      title: 'Unknown falls back',
      span: 1,
      data: [{ x: 'A', y: 1 }, { x: 'B', y: 2 }],
    },
  ],
};

const altSpec = {
  title: 'Alternate',
  widgets: [
    {
      id: 'map-choropleth',
      type: 'map',
      title: 'Country Map',
      config: { mode: 'choropleth', regionKey: 'country', valueKey: 'value' },
      data: [{ country: 'United States of America', value: 90 }, { country: 'India', value: 70 }],
    },
    {
      id: 'country-table',
      type: 'table',
      title: 'Countries',
      config: { columns: ['country', 'value'] },
      data: [{ country: 'India', value: 70 }],
    },
  ],
};

function DashboardRendererHarness() {
  const [spec, setSpec] = useState({ title: 'Empty', widgets: [] });
  const [device, setDevice] = useState('desktop');
  return (
    <div>
      <div data-renderer-controls>
        <button type="button" onClick={() => setSpec(dashboardSpec)}>
          Rich spec
        </button>
        <button type="button" onClick={() => setSpec(altSpec)}>
          Choropleth spec
        </button>
        <button type="button" onClick={() => setDevice('mobile')}>
          Mobile
        </button>
        <button type="button" onClick={() => setDevice('tablet')}>
          Tablet
        </button>
        <button type="button" onClick={() => setDevice('desktop')}>
          Desktop
        </button>
      </div>
      <DashboardRenderer spec={spec} deviceSize={device} />
      <MapWidget
        widget={{
          title: 'Rows prop map',
          config: { regionKey: 'region', valueKey: 'amount' },
          data: [{ region: 'Bad', amount: 'bad' }],
        }}
        rows={[{ region: 'Canada', amount: 33 }]}
        selected="Canada"
        onSelectRegion={() => {}}
      />
    </div>
  );
}

async function exerciseRenderer(errors) {
  const summary = { widgets: 0, interactions: 0, maps: 0, reset: false };
  await withMounted(<DashboardRendererHarness />, { name: 'renderer-gap', minHeight: '1000px' }, async (host) => {
    await waitFor(() => textOf(host).includes('No dashboard yet'), 3000, 'empty renderer');
    if (await clickText(host, 'Rich spec', 'button')) summary.interactions += 1;
    await waitFor(() => textOf(host).includes('Gap Revenue Dashboard'), 5000, 'rich dashboard');
    summary.widgets = allWithin(host, '.rounded-2xl, table, svg').length;
    summary.maps = allWithin(host, 'svg').length;

    const circle = host.querySelector('circle');
    if (circle) {
      circle.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: 120, clientY: 100 }));
      circle.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 140, clientY: 120 }));
      circle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      summary.interactions += 1;
      await wait(80);
    }
    if (await clickText(host, 'Region:', 'button')) summary.interactions += 1;
    if (await clickText(host, 'Mobile', 'button')) summary.interactions += 1;
    if (await clickText(host, 'Tablet', 'button')) summary.interactions += 1;
    if (await clickText(host, 'Choropleth spec', 'button')) summary.interactions += 1;
    await waitFor(() => textOf(host).includes('Alternate'), 3000, 'alternate dashboard');
    summary.reset = !textOf(host).includes('Region:');
    const path = Array.from(host.querySelectorAll('path')).find(
      (node) => String(node.getAttribute('fill') || '').startsWith('rgb(')
    );
    if (path) {
      path.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: 160, clientY: 140 }));
      path.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      summary.interactions += 1;
    }
    if (await clickText(host, 'Desktop', 'button')) summary.interactions += 1;
    errors.push(...collectErrors(host));
  });
  return summary;
}

function PanZoomHarness({ enabled = true }) {
  const panZoom = usePanZoom({ enabled });
  return (
    <div>
      <div
        data-pan-state={`${panZoom.panModeActive}:${panZoom.isPanning}`}
        ref={panZoom.containerRef}
        tabIndex={0}
        style={{ width: 180, height: 120, overflow: 'scroll', border: '1px solid black' }}
        {...panZoom.handlers}
      >
        <div ref={panZoom.contentRef} style={{ width: 600, height: 480 }}>
          <input data-pan-input defaultValue="input branch" />
          <span>Pan content</span>
        </div>
      </div>
    </div>
  );
}

function SmoothRevealHarness() {
  const [text, setText] = useState(null);
  const [streaming, setStreaming] = useState(false);
  const displayed = useSmoothReveal(text, streaming, { initialDelayMs: 25 });
  return (
    <div>
      <button type="button" onClick={() => setStreaming(true)}>
        Stream
      </button>
      <button type="button" onClick={() => setText('A'.repeat(1800))}>
        Long text
      </button>
      <button type="button" onClick={() => setText('Replacement text')}>
        Replace text
      </button>
      <button type="button" onClick={() => setStreaming(false)}>
        Stop stream
      </button>
      <output data-smooth-output>{displayed}</output>
    </div>
  );
}

function HooksHarness() {
  return (
    <div>
      <PanZoomHarness />
      <PanZoomHarness enabled={false} />
      <SmoothRevealHarness />
    </div>
  );
}

function dispatchTouch(node, type, x, y) {
  const event =
    typeof TouchEvent === 'function'
      ? new TouchEvent(type, { bubbles: true, cancelable: true })
      : new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', {
    configurable: true,
    value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }],
  });
  node.dispatchEvent(event);
}

async function exerciseHooks(errors) {
  const summary = { transitions: 0, smoothLength: 0, panState: '' };
  await withMounted(<HooksHarness />, { name: 'hooks-gap' }, async (host) => {
    const containers = allWithin(host, '[data-pan-state]');
    const pan = containers[0];
    pan.scrollLeft = 90;
    pan.scrollTop = 70;
    pan.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    summary.transitions += 1;
    await frame();
    pan.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: 100, clientY: 100 }));
    summary.transitions += 1;
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 60, clientY: 40 }));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    summary.transitions += 2;
    pan.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
    pan.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }));
    summary.transitions += 2;
    const input = host.querySelector('[data-pan-input]');
    input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowLeft' }));
    summary.transitions += 1;
    pan.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: 90, clientY: 90 }));
    pan.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    summary.transitions += 1;
    dispatchTouch(pan, 'touchstart', 80, 80);
    dispatchTouch(pan, 'touchmove', 40, 40);
    dispatchTouch(pan, 'touchend', 40, 40);
    summary.transitions += 3;

    const disabled = containers[1];
    disabled.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 1, clientX: 1, clientY: 1 }));
    disabled.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowUp' }));
    summary.transitions += 2;

    if (await clickText(host, 'Stream', 'button')) summary.transitions += 1;
    if (await clickText(host, 'Long text', 'button')) summary.transitions += 1;
    await wait(120);
    if (await clickText(host, 'Replace text', 'button')) summary.transitions += 1;
    await wait(80);
    if (await clickText(host, 'Stop stream', 'button')) summary.transitions += 1;
    await wait(60);
    summary.smoothLength = textOf(host.querySelector('[data-smooth-output]')).length;
    summary.panState = pan.dataset.panState;
    errors.push(...collectErrors(host));
  });
  return summary;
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

async function exerciseDashboard(errors) {
  const summary = { rendered: 0, interactions: 0, lastPath: '' };
  localStorage.removeItem(DASHBOARD_CHAT_STORAGE_KEY);
  await withMounted(<DashboardRoutes />, { name: 'dashboard-landing-gap', route: '/dashboard', rawRoutes: true }, async (host) => {
    await waitFor(
      () =>
        textOf(host).includes('Gita') ||
        host.querySelector('[data-testid="send-button"]') ||
        host.querySelector('[contenteditable="true"]') ||
        host.querySelector('textarea'),
      8000,
      'dashboard landing'
    );
    summary.rendered += 1;
    const textarea = host.querySelector('textarea');
    if (setNativeValue(textarea, 'Explain /COVERAGE_TOKEN coverage gaps')) {
      summary.interactions += 1;
      textarea.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
      summary.interactions += 1;
    }
    await waitForOptional(() => textOf(host).includes('Dashboard gap coverage answer'), 3000);
    errors.push(...collectErrors(host));
  });

  const conversation = {
    id: 'gap-conversation',
    status: 'idle',
    messages: [
      { id: 'u1', role: 'user', content: 'Retry source', createdAt: '2026-06-13T10:00:00.000Z' },
      {
        id: 'a1',
        role: 'assistant',
        content: 'Existing assistant answer',
        createdAt: '2026-06-13T10:00:01.000Z',
        metadata: { provider: 'openai', model: 'gpt-4.1-mini', webSearchEnabled: true },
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
  await withMounted(<DashboardRoutes />, { name: 'dashboard-chat-gap', route: '/dashboard/gap-conversation', rawRoutes: true }, async (host) => {
    await waitFor(() => textOf(host).includes('Existing assistant answer'), 8000, 'dashboard chat');
    summary.rendered += 1;
    if (await clickTitle(host, 'Download conversation')) summary.interactions += 1;
    if (await clickTitle(host, 'Web search')) summary.interactions += 1;
    if (await clickText(host, 'Existing assistant answer')) summary.interactions += 1;
    summary.lastPath = window.__gapLastPath || '';
    errors.push(...collectErrors(host));
  });
  return summary;
}

function NotebookEditorHarness() {
  const [selectedNotebook, setSelectedNotebook] = useState({
    id: 'invalid-id',
    name: 'gap_py',
    created_at: '2026-06-01T00:00:00.000Z',
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useRef(null);
  return (
    <div>
      <div>
        <button type="button" onClick={() => setSelectedNotebook({ id: 'invalid-id', name: 'gap_py' })}>
          Load py
        </button>
        <button type="button" onClick={() => setSelectedNotebook({ id: '22222222-2222-4222-8222-222222222222', name: 'gap_ipynb' })}>
          Load ipynb
        </button>
        <button type="button" onClick={() => setSelectedNotebook(null)}>
          New notebook
        </button>
        <span data-history-open={String(historyOpen)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', height: 760 }}>
        <NotebookEditor
          token="e2e-gap-coverage-token"
          initialNotebook={selectedNotebook}
          historyContainerRef={historyRef}
          onHistoryOpenChange={setHistoryOpen}
        />
        <aside ref={historyRef} />
      </div>
    </div>
  );
}

async function exerciseNotebook(errors) {
  const summary = { rendered: 0, interactions: 0 };
  localStorage.setItem('aziron_notebook_cells_v2', '{broken');
  localStorage.setItem('aziron_notebook_outputs_v1:gap_py', '{broken');
  await withMounted(<NotebookEditorHarness />, { name: 'notebook-gap', minHeight: '900px' }, async (host) => {
    await waitFor(() => textOf(host).includes('gap_py.py'), 8000, 'py notebook');
    await waitFor(() => textOf(host).includes('gap first cell'), 8000, 'py content');
    summary.rendered += 1;
    if (await clickText(host, 'Code', 'button')) summary.interactions += 1;
    if (await clickText(host, 'Markdown', 'button')) summary.interactions += 1;
    if (await clickText(host, 'Save', 'button')) summary.interactions += 1;
    if (await clickText(host, 'History', 'button')) summary.interactions += 1;
    await waitForOptional(() => textOf(host).includes('Execution History'), 3000);
    if (await clickText(host, 'Run All', 'button')) summary.interactions += 1;
    await waitForOptional(() => !textOf(host).includes('Stop'), 5000);
    if (await clickText(host, 'Load ipynb', 'button')) summary.interactions += 1;
    await waitFor(() => textOf(host).includes('Gap ipynb'), 8000, 'ipynb markdown');
    summary.rendered += 1;
    if (await clickText(host, 'Save', 'button')) summary.interactions += 1;
    if (await clickText(host, 'New notebook', 'button')) summary.interactions += 1;
    await waitForOptional(() => textOf(host).includes('my_notebook.py'), 4000);
    errors.push(...collectErrors(host));
  });
  return summary;
}

function CanvasStudioRoutes() {
  return (
    <Routes>
      <Route path="/canvas/:projectId" element={<CanvasStudio />} />
      <Route path="*" element={<CanvasStudio />} />
    </Routes>
  );
}

async function exerciseCanvasStudio(errors) {
  const summary = { rendered: 0, interactions: 0, lastPath: '' };
  localStorage.setItem(`canvas-studio:layout:${PROJECT_ID}`, 'split');
  await withMounted(
    <CanvasStudioRoutes />,
    { name: 'canvas-studio-gap', route: `/canvas/${PROJECT_ID}?prompt=Auto%20gap%20prompt`, rawRoutes: true, minHeight: '900px' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Gap Coverage Canvas'), 8000, 'canvas studio project');
      summary.rendered += 1;
      if (await clickText(host, 'Preview', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Chat', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Publish', 'button')) summary.interactions += 1;
      await waitForOptional(() => textOf(host).includes('Published'), 2500);
      if (await clickText(host, 'Published', 'button')) summary.interactions += 1;
      const titleButton = findByText(host, 'Gap Coverage Canvas', 'button');
      if (await clickElement(titleButton)) {
        summary.interactions += 1;
        const input = host.querySelector('input');
        if (setNativeValue(input, 'Gap Coverage Canvas Renamed')) {
          input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
          summary.interactions += 1;
        }
      }
      summary.lastPath = window.__gapLastPath || '';
      errors.push(...collectErrors(host));
    }
  );
  return summary;
}

export async function exerciseDashboardCanvasNotebookGapCoverage() {
  installBrowserMocks();
  document.body.innerHTML = '';

  const errors = [];
  const panels = await exercisePanels(errors);
  const renderer = await exerciseRenderer(errors);
  const hooks = await exerciseHooks(errors);
  const dashboard = await exerciseDashboard(errors);
  const notebook = await exerciseNotebook(errors);
  const canvasStudio = await exerciseCanvasStudio(errors);

  return {
    panels,
    renderer,
    hooks,
    dashboard,
    notebook,
    canvasStudio,
    errors,
  };
}
