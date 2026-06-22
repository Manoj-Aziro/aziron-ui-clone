/* global Event, HTMLAnchorElement, HTMLCanvasElement, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, ResizeObserver, document, localStorage, navigator, sessionStorage, window */

import React, { useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import Login from '/src/pages/Login.jsx';
import Settings from '/src/pages/Settings.jsx';
import KnowledgeHubPage from '/src/pages/KnowledgeHub.jsx';
import KHubDocViewer from '/src/components/knowledge-hub/KHubDocViewer.jsx';
import ProfileLayout from '/src/components/profile/ProfileLayout.jsx';
import ProfileOverview from '/src/pages/ProfileOverview.jsx';
import {
  setFileStatusMap,
  setSelectedHubs,
  setViewerFile,
  toggleInitialPage,
} from '/src/redux/slices/kHubSlice.js';
import { MS_OAUTH_STATE_STORAGE_KEY } from '/src/constants.js';

const optionalProfilePageModules = import.meta.glob('/src/pages/Profile.jsx');

const TARGET_FRAGMENTS = [
  'src/pages/Login.jsx',
  'src/pages/Settings.jsx',
  'src/pages/KnowledgeHub.jsx',
  'src/components/knowledge-hub/KHubDocViewer.jsx',
  'src/components/knowledge-hub/KnowledgeHub.jsx',
  'src/components/knowledge-hub/KHubResources.jsx',
  'src/pages/ProfileOverview.jsx',
  'src/components/profile/ProfileLayout.jsx',
  'src/components/profile/ProfileHeader.jsx',
  'src/components/profile/ProfileTabsBar.jsx',
  'src/components/profile/OverviewTabContent.jsx',
];

const futureExpiry = '2026-07-19T09:00:00.000Z';
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

function defaultUser() {
  return {
    id: 'gap-user',
    user_id: 'gap-user',
    username: 'coverage_user',
    name: 'Coverage User',
    email: 'coverage@example.com',
    first_name: 'Coverage',
    last_name: 'User',
    role: 'admin',
    super_user: true,
    groups: ['admin', 'az_pulse_admin', 'gmi_admin'],
  };
}

async function waitFor(predicate, timeoutMs = 6000, message = 'coverage condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (predicate()) return true;
    } catch {
      // Keep polling while React settles.
    }
    await wait(25);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

async function waitForOptional(predicate, timeoutMs = 1500) {
  try {
    await waitFor(predicate, timeoutMs, 'optional condition');
    return true;
  } catch {
    return false;
  }
}

function textOf(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function all(host, selector) {
  return Array.from(host.querySelectorAll(selector));
}

function findByText(host, text, selector = 'button, a, [role="button"], [role="tab"], div, span') {
  const needle = String(text).toLowerCase();
  return all(host, selector).find((node) => textOf(node).toLowerCase().includes(needle));
}

function findByLabel(host, text) {
  const needle = String(text).toLowerCase();
  return all(host, 'button, input, [aria-label]').find((node) =>
    String(node.getAttribute('aria-label') || '').toLowerCase().includes(needle)
  );
}

async function clickElement(element) {
  if (!element || element.disabled) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  element.click();
  await wait(60);
  return true;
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

function blur(element) {
  element?.dispatchEvent(new Event('blur', { bubbles: true }));
}

function pressKey(element, key, options = {}) {
  (element || window).dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ctrlKey: Boolean(options.ctrlKey),
      metaKey: Boolean(options.metaKey),
    })
  );
}

function setViewportWidth(width) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  window.dispatchEvent(new Event('resize'));
}

function installBrowserMocks() {
  const downloads = [];
  window.__authKhubSettingsGapCoverageErrors = [];
  window.__authKhubSettingsGapCoverageDownloads = downloads;
  window.__authKhubSettingsGapWindowOpen = [];

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-auth-khub-settings-token',
      refreshToken: 'e2e-refresh-token',
      expiresAt: futureExpiry,
      user: defaultUser(),
    })
  );

  sessionStorage.removeItem(MS_OAUTH_STATE_STORAGE_KEY);
  window.scrollTo = window.scrollTo || (() => {});
  window.open = (...args) => {
    window.__authKhubSettingsGapWindowOpen.push(args);
    return null;
  };
  window.requestIdleCallback =
    window.requestIdleCallback ||
    ((callback) => window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 }), 1));
  window.cancelIdleCallback = window.cancelIdleCallback || ((id) => window.clearTimeout(id));

  HTMLElement.prototype.scrollIntoView = HTMLElement.prototype.scrollIntoView || (() => {});
  HTMLElement.prototype.setPointerCapture = HTMLElement.prototype.setPointerCapture || (() => {});
  HTMLElement.prototype.releasePointerCapture =
    HTMLElement.prototype.releasePointerCapture || (() => {});
  HTMLElement.prototype.hasPointerCapture = HTMLElement.prototype.hasPointerCapture || (() => false);

  window.matchMedia =
    window.matchMedia ||
    ((query) => ({
      matches: query.includes('max-width')
        ? window.innerWidth < Number(query.match(/\d+/)?.[0] || 768)
        : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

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

  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
    return (
      nativeGetContext?.call(this, type, ...args) ||
      ({
        canvas: this,
        clearRect: () => {},
        drawImage: () => {},
        fillRect: () => {},
        getImageData: () => ({ data: new Uint8ClampedArray(4) }),
        putImageData: () => {},
        save: () => {},
        restore: () => {},
        scale: () => {},
        translate: () => {},
        transform: () => {},
        setTransform: () => {},
        measureText: () => ({ width: 20 }),
      })
    );
  };

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) => {
    const url =
      typeof nativeCreateObjectURL === 'function'
        ? nativeCreateObjectURL(blob)
        : `blob:auth-khub-settings-gap-${downloads.length + 1}`;
    downloads.push({ url, size: blob?.size || 0, type: blob?.type || '' });
    return url;
  };
  window.URL.revokeObjectURL = (url) => {
    downloads.push({ revoked: url });
    nativeRevokeObjectURL?.(url);
  };
  HTMLAnchorElement.prototype.click = function clickDownloadLink() {
    downloads.push({ href: this.href || '', fileName: this.download || '' });
  };

  return { downloads };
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
    window.__authKhubSettingsGapCoverageErrors.push(error?.message || String(error));
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function createCoverageStore(preloadedState = {}) {
  const authUser = defaultUser();
  const auth = {
    isAuthenticated: true,
    token: 'e2e-auth-khub-settings-token',
    refreshToken: 'e2e-refresh-token',
    expiresAt: futureExpiry,
    loading: false,
    status: 'success',
    error: null,
    user: authUser,
    ...(preloadedState.auth || {}),
  };

  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { ...preloadedState, auth },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(store);
  return store;
}

function LocationProbe() {
  const location = useLocation();
  useEffect(() => {
    window.__authKhubSettingsGapLastPath = location.pathname;
  }, [location.pathname]);
  return null;
}

function CoverageProviders({ children, route = '/', store }) {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 1000 * 60 * 5, gcTime: 0 },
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
            <SidebarProvider defaultOpen={false}>
              <CoverageBoundary>
                <LocationProbe />
                {children}
              </CoverageBoundary>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mount(element, options = {}) {
  const host = document.createElement('section');
  host.dataset.coverageHost = options.name || 'auth-khub-settings-gap';
  host.style.cssText = 'width:1280px; min-height:760px; background:white; color:black;';
  document.body.appendChild(host);

  const store = options.store || createCoverageStore(options.preloadedState);
  const root = createRoot(host);
  root.render(
    <CoverageProviders route={options.route || '/'} store={store}>
      {element}
    </CoverageProviders>
  );
  await wait(120);

  return {
    host,
    root,
    store,
    async unmount() {
      try {
        root.unmount();
      } catch {
        // Ignore cleanup errors from already-unmounted roots.
      }
      host.remove();
      await wait(30);
    },
  };
}

function LoginRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<Login />} />
      <Route path="/dashboard" element={<div data-dashboard-route>Dashboard route</div>} />
    </Routes>
  );
}

function SettingsRoutes() {
  return (
    <Routes>
      <Route path="/settings" element={<Settings />} />
      <Route path="/settings/:tabName" element={<Settings />} />
      <Route path="/settings/:tabName/:tabAction" element={<Settings />} />
      <Route path="/settings/:tabName/:tabAction/:tabSubAction" element={<Settings />} />
      <Route path="*" element={<Settings />} />
    </Routes>
  );
}

function ProfileRoutes() {
  return (
    <Routes>
      <Route path="/profile" element={<ProfileLayout />}>
        <Route index element={<ProfileOverview />} />
        <Route path="insurance" element={<div data-profile-insurance>Insurance route</div>} />
        <Route
          path="insurance/submitted"
          element={<div data-profile-submitted>Submitted insurance route</div>}
        />
      </Route>
      <Route path="/settings" element={<div data-profile-settings-route>Settings route</div>} />
    </Routes>
  );
}

async function attempt(summary, bucket, label, fn) {
  try {
    const count = await fn();
    summary[bucket].actions += typeof count === 'number' ? count : 1;
    return count;
  } catch (error) {
    summary.errors.push({ label, message: error?.message || String(error) });
    return 0;
  }
}

async function exerciseLoginBranches() {
  let actions = 0;

  const loginMount = await mount(<LoginRoutes />, {
    name: 'login-success',
    route: '/login',
    preloadedState: {
      auth: {
        isAuthenticated: false,
        token: null,
        refreshToken: null,
        expiresAt: null,
        status: 'idle',
        user: null,
      },
    },
  });
  try {
    await waitFor(() => loginMount.host.querySelector('#username'), 6000, 'login form');
    setNativeValue(loginMount.host.querySelector('#username'), 'x');
    blur(loginMount.host.querySelector('#username'));
    actions += 1;
    setNativeValue(loginMount.host.querySelector('#password'), '');
    blur(loginMount.host.querySelector('#password'));
    actions += 1;
    await clickElement(loginMount.host.querySelector('button[type="submit"]'));
    actions += 1;
    await waitFor(() => loginMount.host.querySelector('[data-testid="username-error"]'));

    setNativeValue(loginMount.host.querySelector('#username'), 'bad value');
    blur(loginMount.host.querySelector('#username'));
    actions += 1;
    await waitFor(() => loginMount.host.textContent.includes('letters, numbers and underscores'));

    setNativeValue(loginMount.host.querySelector('#username'), 'coverage_user');
    setNativeValue(loginMount.host.querySelector('#password'), 'password');
    actions += 2;
    await clickElement(findByLabel(loginMount.host, 'show password'));
    actions += 1;
    await clickElement(loginMount.host.querySelector('button[type="submit"]'));
    actions += 1;
    await waitFor(() => loginMount.host.querySelector('[data-dashboard-route]'), 6000, 'dashboard redirect');
  } finally {
    await loginMount.unmount();
  }

  const failedMount = await mount(<LoginRoutes />, {
    name: 'login-failure',
    route: '/login',
    preloadedState: {
      auth: {
        isAuthenticated: false,
        token: null,
        refreshToken: null,
        expiresAt: null,
        status: 'idle',
        user: null,
      },
    },
  });
  try {
    await waitFor(() => failedMount.host.querySelector('#username'), 6000, 'failed login form');
    setNativeValue(failedMount.host.querySelector('#username'), 'fail_user');
    setNativeValue(failedMount.host.querySelector('#password'), 'password');
    await clickElement(failedMount.host.querySelector('button[type="submit"]'));
    actions += 3;
    await waitFor(() => failedMount.host.querySelector('[data-testid="login-form-error"]'));
  } finally {
    await failedMount.unmount();
  }

  const callbackMount = await mount(<LoginRoutes />, {
    name: 'login-invalid-callback',
    route: '/auth/callback?code=bad-code&state=bad-state',
    preloadedState: {
      auth: {
        isAuthenticated: false,
        token: null,
        refreshToken: null,
        expiresAt: null,
        status: 'idle',
        user: null,
      },
    },
  });
  try {
    await waitFor(() => window.__authKhubSettingsGapLastPath === '/login', 6000, 'invalid callback redirect');
    actions += 1;
  } finally {
    await callbackMount.unmount();
  }

  const redirectMount = await mount(<LoginRoutes />, {
    name: 'login-authenticated-redirect',
    route: '/login',
  });
  try {
    await waitFor(() => redirectMount.host.querySelector('[data-dashboard-route]'), 6000, 'authenticated redirect');
    actions += 1;
  } finally {
    await redirectMount.unmount();
  }

  return actions;
}

async function exerciseSettingsBranches() {
  let actions = 0;
  setViewportWidth(1280);

  const fallbackMount = await mount(<SettingsRoutes />, {
    name: 'settings-fallback',
    route: '/settings/not-a-tab',
  });
  try {
    await waitFor(() => fallbackMount.host.querySelector('[data-testid="settings-heading"]'), 6000, 'settings heading');
    await waitFor(() => window.__authKhubSettingsGapLastPath === '/settings/appearance', 6000, 'settings fallback route');
    actions += 1;
  } finally {
    await fallbackMount.unmount();
  }

  const apiKeysMount = await mount(<SettingsRoutes />, {
    name: 'settings-api-keys',
    route: '/settings/api-keys',
  });
  try {
    await waitFor(() => apiKeysMount.host.textContent.includes('Coverage Provider'), 6000, 'provider keys');
    actions += 1;

    const search = apiKeysMount.host.querySelector('input');
    if (setNativeValue(search, 'Coverage')) actions += 1;
    await clickElement(findByText(apiKeysMount.host, 'Create API Key'));
    await waitForOptional(() => apiKeysMount.host.querySelector('#api-key-name'), 1500);
    actions += 1;
    await clickElement(findByText(apiKeysMount.host, 'Cancel'));
    actions += 1;
  } finally {
    await apiKeysMount.unmount();
  }

  const integrationMount = await mount(<SettingsRoutes />, {
    name: 'settings-integration',
    route: '/settings/integration',
  });
  try {
    await waitFor(() => integrationMount.host.textContent.includes('ServiceNow'), 6000, 'integration tab');
    actions += 1;
  } finally {
    await integrationMount.unmount();
  }

  const supportMount = await mount(<SettingsRoutes />, {
    name: 'settings-support',
    route: '/settings/support',
  });
  try {
    await waitFor(() => supportMount.host.textContent.includes('Documentation'), 6000, 'support tab');
    await clickElement(findByText(supportMount.host, 'Contact Us'));
    actions += 2;
  } finally {
    await supportMount.unmount();
  }

  setViewportWidth(500);
  const mobileMount = await mount(<SettingsRoutes />, {
    name: 'settings-mobile',
    route: '/settings/support',
  });
  try {
    await waitFor(() => mobileMount.host.textContent.includes('Support'), 6000, 'mobile settings');
    await clickElement(findByText(mobileMount.host, 'Support'));
    await wait(80);
    actions += 1;
  } finally {
    await mobileMount.unmount();
    setViewportWidth(1280);
  }

  return actions;
}

function viewerFile(id, fileName) {
  return { id, file_name: fileName, vector_db_id: 'kb-1', collection_id: 'collection-owned' };
}

async function revealSelectionToolbar(host, selectionText) {
  const nativeGetSelection = window.getSelection?.bind(window);
  window.getSelection = () => ({
    toString: () => selectionText,
    getRangeAt: () => ({
      getBoundingClientRect: () => ({ left: 80, top: 160, width: 120, height: 20 }),
    }),
  });
  host
    .querySelector('.flex-1.min-w-0.relative')
    ?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  await waitFor(() => document.querySelector('[data-selection-toolbar]'), 4000, 'selection toolbar');
  window.getSelection = nativeGetSelection;
}

async function clickToolbarButton(labelOrTitle) {
  const toolbar = document.querySelector('[data-selection-toolbar]');
  const button =
    findByText(toolbar, labelOrTitle, 'button') ||
    Array.from(toolbar?.querySelectorAll('button') || []).find((node) =>
      String(node.getAttribute('title') || '').toLowerCase().includes(labelOrTitle.toLowerCase())
    );
  await clickElement(button);
}

async function exerciseDirectKHubDocViewer() {
  let actions = 0;
  const store = createCoverageStore();
  const files = [
    viewerFile('file-md', 'Coverage.md'),
    viewerFile('file-csv', 'Coverage.csv'),
    viewerFile('file-image', 'Coverage.png'),
    viewerFile('file-docx', 'Coverage.docx'),
    viewerFile('file-error', 'Coverage.txt'),
    viewerFile('file-unsupported', 'Coverage.zip'),
  ];

  for (const file of files) {
    store.dispatch(setViewerFile(file));
    const mounted = await mount(<KHubDocViewer />, {
      name: `khub-viewer-${file.id}`,
      store,
    });
    try {
      await waitFor(() => mounted.host.textContent.includes(file.file_name), 6000, `${file.file_name} header`);
      if (file.id === 'file-md') {
        await waitFor(() => mounted.host.textContent.includes('Selected text'), 6000, 'markdown content');
        await revealSelectionToolbar(mounted.host, 'Selected text for knowledge hub coverage');
        await clickToolbarButton('Explain');
        await wait(120);
        actions += 1;
        await revealSelectionToolbar(mounted.host, 'Selected text for knowledge hub coverage');
        await clickToolbarButton('Highlight');
        actions += 1;
        await revealSelectionToolbar(mounted.host, 'Selected text for knowledge hub coverage');
        await clickToolbarButton('Copy');
        actions += 1;
        await revealSelectionToolbar(mounted.host, 'Selected text for knowledge hub coverage');
        await clickToolbarButton('Send to chat');
        actions += 1;

        const nativeGetSelection = window.getSelection?.bind(window);
        window.getSelection = () => ({ toString: () => 'tiny' });
        mounted.host
          .querySelector('.flex-1.min-w-0.relative')
          ?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        window.getSelection = nativeGetSelection;
        actions += 1;
      }

      if (file.id === 'file-csv') {
        await waitFor(() => mounted.host.textContent.includes('Branch'), 6000, 'csv content');
        actions += 1;
      }

      if (file.id === 'file-image') {
        await waitFor(() => mounted.host.querySelector('img[alt="Coverage.png"]'), 6000, 'image preview');
        actions += 1;
      }

      if (file.id === 'file-docx') {
        await waitFor(
          () =>
            mounted.host.textContent.includes('Failed to render document') ||
            mounted.host.textContent.includes('Coverage.docx'),
          6000,
          'docx fallback'
        );
        actions += 1;
      }

      if (file.id === 'file-error') {
        await waitFor(() => mounted.host.textContent.includes('Failed to load'), 6000, 'load error');
        actions += 1;
      }

      if (file.id === 'file-unsupported') {
        await waitFor(() => mounted.host.textContent.includes('Preview not available'), 6000, 'unsupported file');
        actions += 1;
      }

      await clickElement(mounted.host.querySelector('button[title="Download"]'));
      actions += 1;
      await clickElement(findByText(mounted.host, 'Back', 'button'));
      actions += 1;
    } finally {
      await mounted.unmount();
    }
  }

  return actions;
}

async function exerciseKnowledgeHubPageBranches() {
  let actions = 0;

  const initialStore = createCoverageStore();
  initialStore.dispatch(toggleInitialPage(true));
  const initialMount = await mount(<KnowledgeHubPage />, {
    name: 'khub-initial-page',
    store: initialStore,
  });
  try {
    await waitFor(() => initialMount.host.querySelector('[data-testid="khub-initial-page"]'), 6000, 'initial khub page');
    await clickElement(findByText(initialMount.host, 'Add Knowledge Hub'));
    await waitForOptional(() => document.querySelector('[role="dialog"]'), 1200);
    actions += 2;
  } finally {
    await initialMount.unmount();
  }

  const resourcesStore = createCoverageStore();
  resourcesStore.dispatch(toggleInitialPage(false));
  resourcesStore.dispatch(
    setFileStatusMap({
      vectorDBId: 'kb-owned',
      files: [
        {
          id: 'file-md',
          file_name: 'Coverage.md',
          status: 'completed',
          file_size: 2048,
          processed_chunks: 3,
          total_chunks: 3,
          collection_id: 'collection-owned',
        },
        {
          id: 'file-processing',
          file_name: 'Processing.csv',
          status: 'processing',
          file_size: 1024,
          processed_chunks: 1,
          total_chunks: 5,
          collection_id: 'collection-owned',
        },
      ],
    })
  );
  const resourcesMount = await mount(<KnowledgeHubPage />, {
    name: 'khub-resources-page',
    store: resourcesStore,
  });
  try {
    await waitFor(() => resourcesMount.host.querySelector('[data-testid="khub-resources-table"]'), 6000, 'khub resources');
    await waitFor(() => resourcesMount.host.textContent.includes('Owned Coverage Hub'), 6000, 'owned hub row');
    await clickElement(findByText(resourcesMount.host, 'Owned Coverage Hub', 'button'));
    await waitFor(() => resourcesMount.host.textContent.includes('Processing.csv'), 6000, 'expanded file rows');
    actions += 2;

    const selectable = resourcesMount.host.querySelector('[aria-label="Select knowledge hub"]');
    await clickElement(selectable);
    resourcesStore.dispatch(setSelectedHubs([{ id: 'kb-owned', name: 'Owned Coverage Hub' }]));
    actions += 1;

    resourcesStore.dispatch(
      setViewerFile({
        id: 'file-md',
        file_name: 'Coverage.md',
        status: 'completed',
        vector_db_id: 'kb-owned',
        collection_id: 'collection-owned',
      })
    );
    await waitFor(() => resourcesMount.host.textContent.includes('Selected text'), 6000, 'viewer from resources');
    await clickElement(findByText(resourcesMount.host, 'Back', 'button'));
    actions += 2;
  } finally {
    await resourcesMount.unmount();
  }

  const viewerStore = createCoverageStore();
  viewerStore.dispatch(setViewerFile(viewerFile('file-unsupported', 'PageSwitch.zip')));
  const viewerMount = await mount(<KnowledgeHubPage />, {
    name: 'khub-page-viewer-branch',
    store: viewerStore,
  });
  try {
    await waitFor(() => viewerMount.host.textContent.includes('PageSwitch.zip'), 6000, 'page viewer branch');
    await clickElement(findByText(viewerMount.host, 'Back', 'button'));
    actions += 2;
  } finally {
    await viewerMount.unmount();
  }

  return actions;
}

async function exerciseProfileBranches() {
  let actions = 0;
  const mountProfile = await mount(<ProfileRoutes />, {
    name: 'profile-layout-overview',
    route: '/profile',
  });
  try {
    await waitFor(() => mountProfile.host.textContent.includes('Coverage User'), 6000, 'profile user');
    await waitFor(() => mountProfile.host.textContent.includes('Recent activity'), 6000, 'profile overview');
    actions += 2;
  } finally {
    await mountProfile.unmount();
  }

  const insuranceMount = await mount(<ProfileRoutes />, {
    name: 'profile-layout-insurance',
    route: '/profile/insurance',
  });
  try {
    await waitFor(() => insuranceMount.host.querySelector('[data-profile-insurance]'), 6000, 'collapsed profile route');
    actions += 1;
  } finally {
    await insuranceMount.unmount();
  }

  const submittedMount = await mount(<ProfileRoutes />, {
    name: 'profile-layout-submitted',
    route: '/profile/insurance/submitted',
  });
  try {
    await waitFor(() => submittedMount.host.querySelector('[data-profile-submitted]'), 6000, 'submitted profile route');
    actions += 1;
  } finally {
    await submittedMount.unmount();
  }

  return actions;
}

function hitCount(entry, field) {
  if (!entry?.[field]) return 0;
  if (field === 'b') {
    return Object.values(entry.b).flat().filter((count) => count > 0).length;
  }
  return Object.values(entry[field]).filter((count) => count > 0).length;
}

async function collectCoverageTargets() {
  const profilePageLoader = optionalProfilePageModules['/src/pages/Profile.jsx'];
  if (profilePageLoader) {
    await profilePageLoader();
  }

  const requiredFragments = [
    ...TARGET_FRAGMENTS,
    ...(profilePageLoader ? ['src/pages/Profile.jsx'] : []),
  ];
  const coverage = window.__coverage__ || {};
  const keys = Object.keys(coverage);
  const targets = requiredFragments.map((fragment) => {
    const entries = keys.filter((key) => key.includes(fragment));
    const statements = entries.reduce((sum, key) => sum + hitCount(coverage[key], 's'), 0);
    const functions = entries.reduce((sum, key) => sum + hitCount(coverage[key], 'f'), 0);
    const branches = entries.reduce((sum, key) => sum + hitCount(coverage[key], 'b'), 0);
    return { fragment, entries: entries.length, statements, functions, branches };
  });

  return {
    totalKeys: keys.length,
    optionalProfilePagePresent: Boolean(profilePageLoader),
    targets,
    missing: targets
      .filter((target) => target.entries === 0 || target.statements === 0)
      .map((target) => target.fragment),
  };
}

export async function exerciseAuthKhubSettingsGapCoverage() {
  const { downloads } = installBrowserMocks();
  const summary = {
    login: { actions: 0 },
    settings: { actions: 0 },
    knowledgeHub: { actions: 0 },
    profile: { actions: 0 },
    downloads: { count: 0 },
    coverage: { totalKeys: 0, missing: [] },
    errors: [],
  };

  await attempt(summary, 'login', 'login branches', exerciseLoginBranches);
  await attempt(summary, 'settings', 'settings branches', exerciseSettingsBranches);
  await attempt(summary, 'knowledgeHub', 'direct KHub doc viewer', exerciseDirectKHubDocViewer);
  await attempt(summary, 'knowledgeHub', 'knowledge hub page branches', exerciseKnowledgeHubPageBranches);
  await attempt(summary, 'profile', 'profile layout and overview', exerciseProfileBranches);

  summary.downloads.count = downloads.filter((entry) => entry.url || entry.fileName).length;
  summary.errors.push(
    ...Array.from(document.querySelectorAll('[data-coverage-error]')).map((node) => ({
      label: 'react-boundary',
      message: textOf(node),
    })),
    ...(window.__authKhubSettingsGapCoverageErrors || []).map((message) => ({
      label: 'react-boundary',
      message,
    }))
  );
  summary.coverage = await collectCoverageTargets();

  return summary;
}

export default exerciseAuthKhubSettingsGapCoverage;
