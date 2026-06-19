/* global Blob, Event, File, FormData, HTMLAnchorElement, HTMLCanvasElement, HTMLElement, KeyboardEvent, MouseEvent, ResizeObserver, Response, URL, document, indexedDB, localStorage, navigator, sessionStorage, window */

import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pdf } from '@react-pdf/renderer';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { Dialog, DialogContent } from '/src/components/ui/dialog.jsx';

import Models from '/src/pages/Models.jsx';
import CreateApiKeyCard from '/src/components/setting/api-key/CreateApiKeyCard.jsx';
import KeySection from '/src/components/setting/api-key/KeySection.jsx';
import { UsersGroupsTab } from '/src/components/setting/api-key/UsersGroupsTab.jsx';
import AppConnectSection from '/src/components/setting/AppConnectSection.jsx';
import PaginatedDocument from '/src/components/document/PaginatedDocument.jsx';
import DocumentControls from '/src/components/document/DocumentControls.jsx';
import OriginalDocumentViewer from '/src/components/document/OriginalDocumentViewer.jsx';
import ConvertedDocumentViewer from '/src/components/document/ConvertedDocumentViewer.jsx';
import KHubDocViewer from '/src/components/knowledge-hub/KHubDocViewer.jsx';
import KhOneDriveFilePicker from '/src/components/knowledge-hub/KhOneDriveFilePicker.jsx';
import {
  buildCollectionName,
  handleInput,
  handleSubmit,
} from '/src/components/knowledge-hub/utils/form-utils.js';
import ProfessionalTemplate from '/src/templates/resume/preview/professionalTemplate.jsx';
import ProfessionalPdfTemplate from '/src/templates/resume/download/pdf/professionalDlTemplate.jsx';
import { PDF_STYLE_CONFIG } from '/src/templates/resume/styles-config/document-style.js';
import { setSelectedConnection, setViewerFile } from '/src/redux/slices/kHubSlice.js';
import { UserProfileDialog } from '/src/components/user-profile-dialog.jsx';
import Login from '/src/pages/Login.jsx';

const futureExpiry = '2099-01-01T00:00:00.000Z';
const tinyPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=';

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitFor(predicate, timeoutMs = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await wait(25);
  }
  throw new Error('Timed out waiting for docs/settings coverage condition.');
}

function click(element) {
  if (!element) return false;
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  return true;
}

function inputValue(element, value) {
  if (!element) return false;
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(element, value);
  } else {
    element.value = value;
  }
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

function findButton(root, matcher) {
  return Array.from(root.querySelectorAll('button')).find((button) =>
    typeof matcher === 'string' ? button.textContent.includes(matcher) : matcher(button)
  );
}

function installBrowserMocks() {
  const downloads = [];

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-docs-settings-token',
      refreshToken: 'e2e-refresh-token',
      expiresAt: futureExpiry,
      user: {
        id: 'user-coverage',
        username: 'coverage_user',
        email: 'coverage@example.com',
        role: 'admin',
        super_user: true,
        groups: ['admin', 'az_pulse_admin', 'az_ta_admin'],
      },
    })
  );

  sessionStorage.removeItem('ms_oauth_state');
  window.scrollTo = window.scrollTo || (() => {});
  HTMLElement.prototype.scrollIntoView = HTMLElement.prototype.scrollIntoView || (() => {});
  HTMLElement.prototype.scrollTo =
    HTMLElement.prototype.scrollTo ||
    function scrollTo(options = {}) {
      this.scrollTop = typeof options === 'object' ? options.top || 0 : 0;
    };
  HTMLElement.prototype.setPointerCapture = HTMLElement.prototype.setPointerCapture || (() => {});
  HTMLElement.prototype.releasePointerCapture =
    HTMLElement.prototype.releasePointerCapture || (() => {});

  if (!window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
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
    };
  }

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {}, readText: async () => '' },
    });
  }

  const canvasGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
    return (
      canvasGetContext?.call(this, type, ...args) ||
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

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input?.url || input || '');
    if (url.startsWith('data:image') || url.includes('aziroSymbol') || url.endsWith('.png')) {
      const binary = window.atob(tinyPng.split(',')[1]);
      return new Response(Uint8Array.from(binary, (char) => char.charCodeAt(0)), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    }
    return nativeFetch(input, init);
  };

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) => {
    const url =
      typeof nativeCreateObjectURL === 'function'
        ? nativeCreateObjectURL(blob)
        : `blob:docs-settings-coverage-${downloads.length + 1}`;
    downloads.push({ url, size: blob?.size || 0, type: blob?.type || '', fileName: '' });
    return url;
  };
  window.URL.revokeObjectURL = (url) => {
    downloads.push({ revoked: url });
    if (typeof nativeRevokeObjectURL === 'function') nativeRevokeObjectURL(url);
  };
  HTMLAnchorElement.prototype.click = function clickDownloadLink() {
    const latest = downloads.findLast?.((entry) => entry.url) || downloads[downloads.length - 1];
    if (latest) {
      latest.fileName = this.download || '';
      latest.href = this.href || '';
    }
  };

  window.__docsSettingsCoverageDownloads = downloads;
  window.__docsSettingsCoverageErrors = [];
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
    window.__docsSettingsCoverageErrors.push(error?.message || String(error));
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{this.state.error.message}</div>;
    }
    return this.props.children;
  }
}

function createCoverageStore(preloadedState = {}) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-docs-settings-token',
        refreshToken: 'e2e-refresh-token',
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: {
          id: 'user-coverage',
          username: 'coverage_user',
          email: 'coverage@example.com',
          role: 'admin',
          first_name: 'Coverage',
          last_name: 'User',
        },
      },
      ...preloadedState,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });
  setApiClientStore(store);
  return store;
}

function mountReact(element, options = {}) {
  const host = document.createElement('section');
  host.dataset.coverageMount = options.name || 'docs-settings';
  host.style.cssText =
    'position:relative; min-height:420px; width:1200px; max-width:1200px; background:white;';
  document.body.appendChild(host);

  const root = createRoot(host);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const store = options.store || createCoverageStore(options.preloadedState);
  const initialEntries = [options.route || '/'];

  root.render(
    <CoverageBoundary>
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <MemoryRouter initialEntries={initialEntries}>{element}</MemoryRouter>
          </TooltipProvider>
        </QueryClientProvider>
      </Provider>
    </CoverageBoundary>
  );

  return {
    host,
    root,
    store,
    unmount: () => {
      root.unmount();
      host.remove();
      queryClient.clear();
    },
  };
}

function sampleResumeData() {
  return {
    metadata: {
      title: 'Coverage Resume',
      author: 'Coverage Candidate',
    },
    header: {},
    sections: [
      {
        id: 'contact',
        title: 'Contact',
        type: 'keyValue',
        data: {
          Name: 'Coverage Candidate',
          Email: 'coverage@example.com',
          Phone: '',
          Location: 'Remote',
        },
      },
      {
        id: 'summary',
        title: 'Summary',
        type: 'paragraph',
        data: 'Product-minded engineer with coverage-oriented testing experience.',
      },
      {
        id: 'experience',
        title: 'Experience',
        type: 'timeline',
        data: [
          {
            title: 'Senior Engineer',
            organization: 'Aziron',
            startDate: '2024',
            endDate: 'Present',
            description: 'Built deterministic browser coverage.',
            highlights: ['Raised statements coverage', 'Exercised edge branches'],
          },
          {
            title: 'Engineer',
            organization: '',
            startDate: '2022',
            endDate: '',
            description: '',
            highlights: [],
          },
        ],
      },
      {
        id: 'skills',
        title: 'Skills',
        type: 'tags',
        data: [
          { title: 'Languages', highlights: ['JavaScript', 'Python'] },
          { title: 'Testing', highlights: ['Playwright', 'Vitest'] },
        ],
      },
      {
        id: 'tools',
        title: 'Tools',
        type: 'tags',
        data: ['React', 'Redux', 'PDF'],
      },
      {
        id: 'certifications',
        title: 'Certifications',
        type: 'list',
        data: [
          { name: 'Coverage Professional', issuer: 'Aziron', date: '2026' },
          'Browser Instrumentation',
        ],
      },
      {
        id: 'projects',
        title: 'Projects',
        type: 'cards',
        data: [
          {
            title: 'Docs Coverage',
            description: 'Covered document and settings modules.',
            tags: ['E2E', 'Istanbul'],
            metadata: { impact: 'high' },
          },
        ],
      },
      {
        id: 'unsupported',
        title: 'Unsupported',
        type: 'unknown',
        data: 'fallback',
      },
      {
        id: 'hidden',
        title: 'Hidden',
        type: 'paragraph',
        visible: false,
        data: 'This should not render.',
      },
    ],
  };
}

async function attempt(summary, bucket, label, fn) {
  try {
    console.info(`[docs-settings-coverage] start ${label}`);
    const value = await fn();
    console.info(`[docs-settings-coverage] end ${label}`);
    summary.modules[bucket] += typeof value === 'number' ? value : 1;
    summary.totalActions += typeof value === 'number' ? value : 1;
    return value;
  } catch (error) {
    console.info(`[docs-settings-coverage] error ${label}: ${error?.message || error}`);
    summary.errors.push({ label, message: error?.message || String(error) });
    return 0;
  }
}

async function exerciseModels(summary) {
  const mount = mountReact(<Models />, { name: 'models', route: '/models' });
  try {
    console.info('[docs-settings-coverage] models wait table');
    await waitFor(() => mount.host.querySelector('table, [role="dialog"]'));
    console.info('[docs-settings-coverage] models register open');
    click(findButton(mount.host, 'Register model'));
    await waitFor(() => document.querySelector('[role="dialog"]'));
    const registerDialog = document.querySelector('[role="dialog"]');
    console.info('[docs-settings-coverage] models register empty submit');
    click(findButton(registerDialog, 'Register'));
    console.info('[docs-settings-coverage] models register notebook mode');
    click(findButton(registerDialog, 'From notebook'));
    await wait(50);
    const notebookSelect = registerDialog.querySelector('select');
    inputValue(notebookSelect, 'coverage-notebook');
    await waitFor(() => registerDialog.textContent.includes('sentiment-model'));
    console.info('[docs-settings-coverage] models register notebook submit');
    click(findButton(registerDialog, 'Register'));
    await wait(100);

    console.info('[docs-settings-coverage] models promote open');
    click(findButton(mount.host, 'Promote'));
    await waitFor(() => document.querySelector('[role="dialog"]'));
    console.info('[docs-settings-coverage] models promote submit');
    click(findButton(document.querySelector('[role="dialog"]'), 'Promote'));
    await wait(100);

    console.info('[docs-settings-coverage] models history open');
    click(findButton(mount.host, 'History'));
    await waitFor(() => document.querySelector('[role="dialog"]'));
    console.info('[docs-settings-coverage] models history close');
    click(findButton(document.querySelector('[role="dialog"]'), 'Close'));
    await wait(50);

    console.info('[docs-settings-coverage] models predict open');
    click(findButton(mount.host, 'Predict'));
    await waitFor(() => document.querySelector('[role="dialog"] textarea'));
    inputValue(document.querySelector('[role="dialog"] textarea'), '{"rows":[{"value":42}]}');
    const typeSelect = document.querySelector('[role="dialog"] select');
    inputValue(typeSelect, 'tabular');
    console.info('[docs-settings-coverage] models predict submit');
    click(findButton(document.querySelector('[role="dialog"]'), 'Predict'));
    await wait(100);

    console.info('[docs-settings-coverage] models delete open');
    click(findButton(mount.host, 'Delete'));
    await waitFor(() => document.querySelector('[role="dialog"]'));
    console.info('[docs-settings-coverage] models delete submit');
    click(findButton(document.querySelector('[role="dialog"]'), 'Delete'));
    await wait(100);
    return 8;
  } finally {
    mount.unmount();
  }
}

async function exerciseCreateApiKeyCard() {
  function CreateCardHarness({ mode = 'create' }) {
    const [form, setForm] = useState({
      apiKeyName: mode === 'edit' ? '' : 'Coverage Provider',
      description: 'Coverage description',
      provider: 'openai',
      providerApiKey: '',
      providerModels: [],
    });
    return (
      <Routes>
        <Route
          path="/settings/api-keys/edit/:tabSubAction"
          element={
            <CreateApiKeyCard
              {...form}
              mode={mode}
              onChange={({ field, value }) => setForm((current) => ({ ...current, [field]: value }))}
              onCancel={() => {
                window.__docsSettingsCreateCancelled = true;
              }}
              onCreate={() => {
                window.__docsSettingsCreateCount = (window.__docsSettingsCreateCount || 0) + 1;
              }}
            />
          }
        />
        <Route
          path="*"
          element={
            <CreateApiKeyCard
              {...form}
              mode={mode}
              onChange={({ field, value }) => setForm((current) => ({ ...current, [field]: value }))}
              onCancel={() => {
                window.__docsSettingsCreateCancelled = true;
              }}
              onCreate={() => {
                window.__docsSettingsCreateCount = (window.__docsSettingsCreateCount || 0) + 1;
              }}
            />
          }
        />
      </Routes>
    );
  }

  const mount = mountReact(<CreateCardHarness />, { name: 'create-api-key', route: '/' });
  try {
    await waitFor(() => mount.host.querySelector('#provider-api-key'));
    click(mount.host.querySelector('[aria-label="Show API key"]'));
    pressKey(mount.host.querySelector('#provider-api-key'), 'a');
    pasteValue(mount.host.querySelector('#provider-api-key'), 'sk-valid-coverage-key');
    await waitFor(() => mount.host.textContent.includes('API key validated successfully'));
    click(Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('Choose models')));
    await wait(50);
    click(Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('gpt-4.1-mini')));
    click(mount.host.querySelector('button[type="submit"]'));
    await wait(100);
  } finally {
    mount.unmount();
  }

  const editMount = mountReact(<CreateCardHarness mode="edit" />, {
    name: 'edit-api-key',
    route: '/settings/api-keys/edit/Coverage%20Provider',
  });
  try {
    await waitFor(() => editMount.host.querySelector('#api-key-name'));
    await waitFor(() => editMount.host.querySelector('#api-key-name').value.includes('Coverage'));
    click(editMount.host.querySelector('button[type="submit"]'));
    await wait(50);
  } finally {
    editMount.unmount();
  }

  return 6;
}

async function exerciseKeySection() {
  const mount = mountReact(
    <Routes>
      <Route path="/settings/:tabName" element={<KeySection />} />
      <Route path="/settings/:tabName/:tabAction" element={<KeySection />} />
      <Route path="/settings/:tabName/:tabAction/:tabSubAction" element={<KeySection />} />
    </Routes>,
    { name: 'key-section', route: '/settings/api-keys' }
  );
  try {
    await waitFor(() => mount.host.querySelector('input'));
    inputValue(mount.host.querySelector('input'), 'Coverage');
    click(findButton(mount.host, 'Create API Key'));
    await waitFor(() => mount.host.querySelector('#api-key-name'));
    click(findButton(mount.host, 'Cancel'));
    await wait(100);
    return 3;
  } finally {
    mount.unmount();
  }
}

async function exerciseUsersGroupsTab() {
  function UsersHarness() {
    const [assignedUsers, setAssignedUsers] = useState([
      {
        id: 'user-1',
        name: 'Coverage User',
        email: 'coverage@example.com',
        role: 'User',
        lastUpdated: '2026-06-18T09:00:00.000Z',
      },
      {
        id: 'group-1',
        name: 'Coverage Group',
        email: 'group@example.com',
        role: 'User Group',
        lastUpdated: '2026-06-17T09:00:00.000Z',
      },
    ]);
    const [isAddingUser, setIsAddingUser] = useState(false);
    const [newUserSearch, setNewUserSearch] = useState('');
    const [newUserRole, setNewUserRole] = useState('User');
    const [selectedUsers, setSelectedUsers] = useState([]);
    const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
    return (
      <UsersGroupsTab
        assignedUsers={assignedUsers}
        setAssignedUsers={setAssignedUsers}
        isAddingUser={isAddingUser}
        setIsAddingUser={setIsAddingUser}
        newUserSearch={newUserSearch}
        setNewUserSearch={setNewUserSearch}
        newUserRole={newUserRole}
        setNewUserRole={setNewUserRole}
        selectedUsers={selectedUsers}
        setSelectedUsers={setSelectedUsers}
        sortConfig={sortConfig}
        setSortConfig={setSortConfig}
        availableUsers={[
          {
            id: 'user-2',
            name: 'New Coverage User',
            email: 'new@example.com',
            avatar: tinyPng,
          },
        ]}
        formatDate={(value) => new Date(value).toLocaleDateString('en-US')}
      />
    );
  }

  const mount = mountReact(<UsersHarness />, { name: 'users-groups' });
  try {
    await waitFor(() => mount.host.querySelector('table'));
    click(mount.host.querySelector('thead button'));
    click(mount.host.querySelector('[role="checkbox"]'));
    click(findButton(mount.host, 'Add User/Group'));
    await wait(50);
    inputValue(mount.host.querySelector('input'), 'New');
    await wait(50);
    click(Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('New Coverage User')));
    await wait(50);
    click(findButton(mount.host, 'Remove'));
    await wait(50);
    return 5;
  } finally {
    mount.unmount();
  }
}

async function exerciseAppConnect() {
  const mount = mountReact(<AppConnectSection />, { name: 'app-connect' });
  try {
    await waitFor(() => mount.host.textContent.includes('ServiceNow'));
    click(findButton(mount.host, (button) => button.textContent.includes('Slack')));
    await wait(50);
    click(findButton(mount.host, (button) => button.textContent.includes('ServiceNow')));
    await waitFor(() =>
      Array.from(mount.host.querySelectorAll('h2')).some((heading) =>
        heading.textContent.includes('ServiceNow')
      )
    );
    click(findButton(mount.host, (button) => button.textContent.includes('Connect account')));
    await waitFor(() => document.querySelector('[role="dialog"]'));
    const dialog = document.querySelector('[role="dialog"]');
    click(findButton(dialog, 'Connect account'));
    await wait(50);
    const fields = Array.from(dialog.querySelectorAll('input'));
    inputValue(fields[0], 'https://coverage.service-now.com');
    inputValue(fields[1], 'client-id');
    inputValue(fields[2], 'client-secret');
    click(findButton(dialog, 'Connect account'));
    await wait(100);
    click(findButton(mount.host, (button) => button.textContent.includes('Outlook')));
    await wait(50);
    const iconButtons = Array.from(mount.host.querySelectorAll('button[aria-label]'));
    click(iconButtons.find((button) => button.getAttribute('aria-label')?.includes('Refresh')));
    await wait(100);
    click(iconButtons.find((button) => button.getAttribute('aria-label')?.includes('Disconnect')));
    await waitFor(() => document.querySelector('[role="dialog"]'));
    click(findButton(document.querySelector('[role="dialog"]'), 'Disconnect'));
    await wait(100);
    return 7;
  } finally {
    mount.unmount();
  }
}

async function exerciseDocumentControls() {
  function ControlsHarness() {
    const [zoom, setZoom] = useState(100);
    const [page, setPage] = useState(2);
    return (
      <DocumentControls
        zoom={zoom}
        onZoomIn={() => setZoom((value) => Math.min(200, value + 10))}
        onZoomOut={() => setZoom((value) => Math.max(50, value - 10))}
        showFormatSelector
        onDownloadPdf={() => {
          window.__docsSettingsControlDownloads = (window.__docsSettingsControlDownloads || 0) + 1;
        }}
        onDownloadDocx={() => {
          window.__docsSettingsControlDownloads = (window.__docsSettingsControlDownloads || 0) + 1;
        }}
        currentPage={page}
        totalPages={5}
        onPageChange={setPage}
      />
    );
  }

  const mount = mountReact(<ControlsHarness />, { name: 'document-controls' });
  try {
    await waitFor(() => mount.host.querySelector('[data-document-controls="true"]'));
    click(mount.host.querySelector('[data-testid="doc-controls-zoom-in"]'));
    click(mount.host.querySelector('[data-testid="doc-controls-zoom-out"]'));
    const pageInput = mount.host.querySelector('[data-testid="doc-controls-page-input"]');
    inputValue(pageInput, 'abc');
    pressKey(pageInput, 'Enter');
    inputValue(pageInput, '9');
    pressKey(pageInput, 'Enter');
    inputValue(pageInput, '3');
    pressKey(pageInput, 'Enter');
    pressKey(window, '?');
    pressKey(window, '+', { ctrlKey: true });
    pressKey(window, '-', { ctrlKey: true });
    pressKey(window, '0', { ctrlKey: true });
    pressKey(window, 'PageUp');
    pressKey(window, 'PageDown');
    pressKey(window, 'Home');
    pressKey(window, 'End');
    click(mount.host.querySelector('[data-testid="doc-controls-download-trigger"]'));
    await wait(50);
    click(document.querySelector('[data-testid="doc-controls-download-pdf"]'));
    click(mount.host.querySelector('[data-testid="doc-controls-download-trigger"]'));
    await wait(50);
    click(document.querySelector('[data-testid="doc-controls-download-docx"]'));
    return 12;
  } finally {
    mount.unmount();
  }
}

async function exerciseDocumentViewers() {
  const resumeData = sampleResumeData();
  const Template = ({ documentData, styleConfig }) => (
    <div className={styleConfig.content}>
      <section>
        <h1>Coverage Document</h1>
        <p>{documentData.metadata.title}</p>
        <ul>
          {Array.from({ length: 12 }).map((_, index) => (
            <li key={index}>Long list item {index}</li>
          ))}
        </ul>
        <table>
          <tbody>
            {Array.from({ length: 8 }).map((_, index) => (
              <tr key={index}>
                <td>Row {index}</td>
                <td>Value {index}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <span>alpha</span>
          <span>beta</span>
          <span>gamma</span>
          <span>delta</span>
        </div>
      </section>
    </div>
  );

  const paginated = mountReact(
    <PaginatedDocument
      Template={Template}
      documentData={resumeData}
      styleConfig={PDF_STYLE_CONFIG}
      pageHeight={360}
      pageWidth={320}
    />,
    { name: 'paginated-document' }
  );
  try {
    await waitFor(() => paginated.host.querySelector('[data-page]'));
  } finally {
    paginated.unmount();
  }

  const controlsCount = await exerciseDocumentControls();

  const originalEmpty = mountReact(<OriginalDocumentViewer file={null} />, {
    name: 'original-empty',
  });
  try {
    await waitFor(() => originalEmpty.host.textContent.length > 0);
  } finally {
    originalEmpty.unmount();
  }

  const originalImage = mountReact(
    <OriginalDocumentViewer
      file={{ name: 'coverage.png', type: 'image/png', data: tinyPng, size: 100 }}
    />,
    { name: 'original-image' }
  );
  try {
    await waitFor(() => originalImage.host.querySelector('img'));
    click(originalImage.host.querySelector('[data-testid="doc-controls-download-btn"]'));
  } finally {
    originalImage.unmount();
  }

  const convertedEmpty = mountReact(<ConvertedDocumentViewer documentData={{}} />, {
    name: 'converted-empty',
  });
  try {
    await waitFor(() => convertedEmpty.host.textContent.length > 0);
  } finally {
    convertedEmpty.unmount();
  }

  const convertedMissingTemplate = mountReact(
    <ConvertedDocumentViewer documentData={resumeData} type="resume" template="missing-template" />,
    { name: 'converted-missing-template' }
  );
  try {
    await waitFor(() => convertedMissingTemplate.host.textContent.length > 0);
  } finally {
    convertedMissingTemplate.unmount();
  }

  const converted = mountReact(
    <ConvertedDocumentViewer
      documentData={resumeData}
      originalFile={{ name: 'coverage-resume.pdf', type: 'application/pdf', data: tinyPng }}
      type="resume"
      template="professional"
      dataAttribute="data-converted-coverage"
    />,
    { name: 'converted-document' }
  );
  try {
    await waitFor(() => converted.host.querySelector('[role="document"]'));
    await wait(1300);
    click(converted.host.querySelector('[data-testid="doc-controls-zoom-in"]'));
    click(converted.host.querySelector('[data-testid="doc-controls-zoom-out"]'));
    click(converted.host.querySelector('[data-testid="doc-controls-download-trigger"]'));
    await wait(50);
    click(document.querySelector('[data-testid="doc-controls-download-pdf"]'));
    click(converted.host.querySelector('[data-testid="doc-controls-download-trigger"]'));
    await wait(50);
    click(document.querySelector('[data-testid="doc-controls-download-docx"]'));
  } finally {
    converted.unmount();
  }

  return controlsCount + 8;
}

async function exerciseKnowledgeHub(summary) {
  const viewerStore = createCoverageStore();
  const viewerFiles = [
    {
      id: 'file-md',
      file_name: 'Coverage.md',
      vector_db_id: 'kb-1',
      collection_id: 'collection-1',
    },
    {
      id: 'file-csv',
      file_name: 'Coverage.csv',
      vector_db_id: 'kb-1',
      collection_id: 'collection-1',
    },
    {
      id: 'file-image',
      file_name: 'Coverage.png',
      vector_db_id: 'kb-1',
      collection_id: 'collection-1',
    },
    {
      id: 'file-unsupported',
      file_name: 'Coverage.zip',
      vector_db_id: 'kb-1',
      collection_id: 'collection-1',
    },
  ];

  for (const file of viewerFiles) {
    viewerStore.dispatch(setViewerFile(file));
    const mount = mountReact(<KHubDocViewer />, {
      name: `khub-viewer-${file.id}`,
      store: viewerStore,
    });
    try {
      await waitFor(() => mount.host.textContent.length > 0);
      await wait(150);
      click(mount.host.querySelector('button[title="Download"]'));
      click(findButton(mount.host, 'Back'));
    } finally {
      mount.unmount();
    }
  }

  const pickerStore = createCoverageStore();
  const selectedConnection = {
    id: 'conn-ms',
    provider: 'microsoft',
    account_email: 'coverage@example.com',
  };
  pickerStore.dispatch({
    type: 'kHub/setCloudConnections',
    payload: [selectedConnection],
  });
  pickerStore.dispatch(setSelectedConnection(selectedConnection));
  pickerStore.dispatch({
    type: 'kHub/setResource',
    payload: { id: 'kb-1', name: 'Coverage Knowledge Hub' },
  });

  const pickerMount = mountReact(
    <Dialog open>
      <DialogContent>
        <KhOneDriveFilePicker
          onSuccess={() => {
            window.__docsSettingsPickerSuccess = true;
          }}
        />
      </DialogContent>
    </Dialog>,
    { name: 'onedrive-picker', store: pickerStore }
  );
  try {
    await waitFor(() => pickerMount.host.textContent.includes('Coverage.pdf'));
    click(Array.from(pickerMount.host.querySelectorAll('[role="checkbox"]'))[0]);
    await wait(50);
    click(findButton(pickerMount.host, 'Load Files'));
    await wait(150);
    click(findButton(pickerMount.host, 'Shared with me'));
    await wait(100);
    const rows = Array.from(pickerMount.host.querySelectorAll('tbody tr'));
    click(rows.find((row) => row.textContent.includes('Policies')));
    await wait(100);
    click(findButton(pickerMount.host, (button) => button.textContent.includes('Home')));
    await wait(50);
  } finally {
    pickerMount.unmount();
  }

  await exerciseFormUtils(summary);
  return 8;
}

async function exerciseFormUtils(summary) {
  const dispatches = [];
  const dispatch = (action) => {
    dispatches.push(action?.type || String(action));
    return action;
  };
  const errors = [];
  const setFormErrors = (value) => errors.push(value);

  const goodFile = new File(['coverage'], 'coverage.txt', { type: 'text/plain' });
  await handleInput([goodFile], [], dispatch);
  await handleInput([goodFile], [{ name: 'coverage.txt' }], dispatch);
  await handleInput([new File(['bad'], 'coverage.exe', { type: 'application/octet-stream' })], [], dispatch);

  const form = document.createElement('form');
  const name = document.createElement('input');
  name.name = 'k-h-name';
  name.value = 'Coverage Hub';
  const description = document.createElement('input');
  description.name = 'k-h-description';
  description.value = 'Coverage hub description';
  form.append(name, description);
  document.body.appendChild(form);
  const dbId = await handleSubmit(
    { preventDefault: () => {}, target: form },
    [{ id: 1, name: 'coverage.txt' }],
    dispatch,
    setFormErrors,
    null
  );
  form.remove();

  const invalidForm = document.createElement('form');
  const invalidName = document.createElement('input');
  invalidName.name = 'k-h-name';
  invalidName.value = 'Bad';
  const invalidDescription = document.createElement('input');
  invalidDescription.name = 'k-h-description';
  invalidDescription.value = 'No';
  invalidForm.append(invalidName, invalidDescription);
  document.body.appendChild(invalidForm);
  await handleSubmit(
    { preventDefault: () => {}, target: invalidForm },
    [],
    dispatch,
    setFormErrors,
    { id: 'existing-kb' }
  );
  invalidForm.remove();

  const slug = buildCollectionName('Coverage Hub!');
  summary.formUtils = {
    dispatches: dispatches.length,
    errors: errors.length,
    dbId,
    slug,
  };
  summary.modules.knowledgeHub += 4;
  summary.totalActions += 4;
}

async function exerciseTemplates(summary) {
  const resumeData = sampleResumeData();
  ProfessionalTemplate({ documentData: null, styleConfig: PDF_STYLE_CONFIG });
  ProfessionalPdfTemplate({ documentData: null });

  const previewMount = mountReact(
    <ProfessionalTemplate documentData={resumeData} styleConfig={PDF_STYLE_CONFIG} />,
    { name: 'professional-preview-template' }
  );
  try {
    await waitFor(() => previewMount.host.querySelector('[data-testid="resume-template-professional"]'));
  } finally {
    previewMount.unmount();
  }

  const inlineTagsData = {
    ...resumeData,
    sections: resumeData.sections.map((section) =>
      section.id === 'skills' ? { ...section, data: ['Coverage', 'Branching'] } : section
    ),
  };
  const inlineMount = mountReact(
    <ProfessionalTemplate documentData={inlineTagsData} styleConfig={PDF_STYLE_CONFIG} />,
    { name: 'professional-inline-tags' }
  );
  try {
    await waitFor(() => inlineMount.host.querySelector('[data-testid="resume-tags-inline"]'));
  } finally {
    inlineMount.unmount();
  }

  const blob = await pdf(<ProfessionalPdfTemplate documentData={resumeData} />).toBlob();
  summary.pdf = { size: blob.size, type: blob.type };
  return 5;
}

async function exerciseProfileAndLogin() {
  const profileMount = mountReact(<UserProfileDialog open onOpenChange={() => {}} />, {
    name: 'profile-dialog',
  });
  try {
    await waitFor(() => profileMount.host.textContent.includes('Coverage'));
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    tabs.slice(1).forEach((tab) => click(tab));
  } finally {
    profileMount.unmount();
  }

  const missingStore = createCoverageStore({
    auth: {
      isAuthenticated: true,
      token: 'e2e-docs-settings-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      loading: false,
      status: 'success',
      error: null,
      user: null,
    },
  });
  const missingMount = mountReact(<UserProfileDialog open onOpenChange={() => {}} />, {
    name: 'profile-missing-user',
    store: missingStore,
  });
  try {
    await waitFor(() => missingMount.host.textContent.includes('Missing user id'));
  } finally {
    missingMount.unmount();
  }

  const loginStore = createCoverageStore({
    auth: {
      isAuthenticated: false,
      token: null,
      refreshToken: null,
      expiresAt: null,
      loading: false,
      status: 'idle',
      error: null,
      user: null,
    },
  });
  const loginMount = mountReact(
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<Login />} />
      <Route path="/dashboard" element={<div data-dashboard-route />} />
    </Routes>,
    { name: 'login-form', route: '/login', store: loginStore }
  );
  try {
    await waitFor(() => loginMount.host.querySelector('#username'));
    inputValue(loginMount.host.querySelector('#username'), 'x');
    loginMount.host.querySelector('#username').dispatchEvent(new Event('blur', { bubbles: true }));
    inputValue(loginMount.host.querySelector('#password'), '');
    loginMount.host.querySelector('#password').dispatchEvent(new Event('blur', { bubbles: true }));
    click(loginMount.host.querySelector('button[type="submit"]'));
    await wait(50);
    inputValue(loginMount.host.querySelector('#username'), 'bad value');
    await wait(20);
    inputValue(loginMount.host.querySelector('#username'), 'coverage_user');
    inputValue(loginMount.host.querySelector('#password'), 'password');
    click(loginMount.host.querySelector('[aria-label]'));
    click(loginMount.host.querySelector('button[type="submit"]'));
    await waitFor(() => loginMount.host.querySelector('[data-dashboard-route]'));
  } finally {
    loginMount.unmount();
  }

  const ssoMount = mountReact(
    <Routes>
      <Route path="/login" element={<Login />} />
    </Routes>,
    { name: 'login-sso', route: '/login', store: loginStore }
  );
  try {
    await waitFor(() => ssoMount.host.querySelector('#username'));
    await wait(50);
  } finally {
    ssoMount.unmount();
  }

  const callbackStore = createCoverageStore({
    auth: {
      isAuthenticated: false,
      token: null,
      refreshToken: null,
      expiresAt: null,
      loading: false,
      status: 'idle',
      error: null,
      user: null,
    },
  });
  const callbackMount = mountReact(
    <Routes>
      <Route path="/auth/callback" element={<Login />} />
      <Route path="/login" element={<div data-login-redirect />} />
    </Routes>,
    {
      name: 'login-callback',
      route: '/auth/callback?code=bad-code&state=bad-state',
      store: callbackStore,
    }
  );
  try {
    await waitFor(() => callbackMount.host.querySelector('[data-login-redirect]'));
  } finally {
    callbackMount.unmount();
  }

  return 7;
}

export async function exerciseDocsSettingsCoverage() {
  const { downloads } = installBrowserMocks();
  const summary = {
    modules: {
      models: 0,
      settings: 0,
      documents: 0,
      knowledgeHub: 0,
      templates: 0,
      profileLogin: 0,
    },
    downloads: { count: 0 },
    pdf: null,
    formUtils: null,
    totalActions: 0,
    errors: [],
  };

  await attempt(summary, 'models', 'models page flows', () => exerciseModels(summary));
  await attempt(summary, 'settings', 'create api key card', exerciseCreateApiKeyCard);
  await attempt(summary, 'settings', 'key section', exerciseKeySection);
  await attempt(summary, 'settings', 'users groups tab', exerciseUsersGroupsTab);
  await attempt(summary, 'settings', 'app connect section', exerciseAppConnect);
  await attempt(summary, 'documents', 'document viewers and controls', exerciseDocumentViewers);
  await attempt(summary, 'knowledgeHub', 'knowledge hub viewer and picker', () =>
    exerciseKnowledgeHub(summary)
  );
  await attempt(summary, 'templates', 'resume templates', () => exerciseTemplates(summary));
  await attempt(summary, 'profileLogin', 'profile dialog and login form', exerciseProfileAndLogin);

  summary.downloads.count = downloads.filter((entry) => entry.url || entry.fileName).length;
  summary.errors.push(...(window.__docsSettingsCoverageErrors || []).map((message) => ({
    label: 'react-boundary',
    message,
  })));
  return summary;
}
