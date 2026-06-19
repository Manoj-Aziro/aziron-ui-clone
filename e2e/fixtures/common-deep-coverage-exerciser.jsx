/* global Blob, Event, File, FileReader, FormData, HTMLCanvasElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, Response, URL, document, indexedDB, localStorage, navigator, window */

import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { Dialog, DialogContent } from '/src/components/ui/dialog.jsx';

import { AppNotifications } from '/src/components/notification/app.jsx';
import { NotificationActions } from '/src/components/notification/actions.jsx';
import { NotificationPanel } from '/src/components/notification/panel.jsx';
import { NotificationTabs } from '/src/components/notification/tabs.jsx';
import { formatNotificationTime } from '/src/components/notification/time-formatter.js';
import { LoginForm } from '/src/components/login-form.jsx';
import ProfileInsuranceOverview from '/src/pages/ProfileInsuranceOverview.jsx';
import { VectorDatabaseStep } from '/src/components/form-wizard/VectorDatabaseStep.jsx';
import { SummaryStep } from '/src/components/form-wizard/SummaryStep.jsx';
import { ToolCategoryModalContent } from '/src/components/form-wizard/ToolCategoryModalContent.jsx';
import { ToolConfigurationStep } from '/src/components/form-wizard/ToolConfigurationStep.jsx';
import { ConfigurationDialog } from '/src/components/form-wizard/ConfigurationDialog.jsx';
import { TileCard } from '/src/components/form-wizard/TileCard.jsx';
import { PersonaStep } from '/src/components/form-wizard/PersonaStep.jsx';
import { WorkflowStep } from '/src/components/form-wizard/WorkflowStep.jsx';
import { DocxPreview } from '/src/components/preview-renderers/DocxPreview.jsx';
import { ExcelPreview } from '/src/components/preview-renderers/ExcelPreview.jsx';
import {
  buildCollectionName,
  delCollnsNdInvalQry,
  handleInput,
  handleSubmit,
  uploadFiles,
} from '/src/components/knowledge-hub/utils/form-utils.js';
import { useAgents } from '/src/hooks/useAgents.js';
import { useDiscoveryTools } from '/src/hooks/useDiscoveryTools.js';
import { useNotificationStream } from '/src/hooks/useNotificationStream.js';
import {
  GMI_AGENT_CONFIG_QUERY_KEY,
  GMI_ENROLLMENT_PREFILL_QUERY_KEY,
  GMI_PENDING_ENROLLMENT_QUERY_KEY,
} from '/src/hooks/useInsuranceGmiPolicy.js';

const futureExpiry = '2026-07-19T09:00:00.000Z';
const tinyPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=';
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitFor(predicate, timeoutMs = 6000, message = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (predicate()) return true;
    } catch {
      // keep polling
    }
    await wait(25);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

function textOf(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function findButton(host, matcher) {
  return Array.from(host.querySelectorAll('button, [role="button"], [role="tab"], [role="menuitem"]')).find(
    (button) =>
      typeof matcher === 'string'
        ? textOf(button).toLowerCase().includes(matcher.toLowerCase())
        : matcher(button)
  );
}

async function click(element) {
  if (!element || element.disabled) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  element.click();
  await wait(70);
  return true;
}

function setValue(element, value) {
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

function keydown(element, key) {
  (element || window).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

class Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    window.__commonCoverageErrors.push(error?.message || String(error));
  }

  render() {
    if (this.state.error) {
      return <div data-coverage-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function notificationSamples() {
  return [
    {
      id: 'approval-1',
      type: 'approval',
      category: 'approvals',
      title: 'Approve flow execution',
      message: 'Flow execution requires approval',
      created_at: new Date(Date.now() - 90 * 1000).toISOString(),
      is_read: false,
      status: 'pending',
      execution_id: 'exec-1',
      node_id: 'node-1',
      persistent: true,
      actions: [
        {
          action_type: 'approve_flow',
          label: 'Approve',
          action_payload: { execution_id: 'exec-1', node_id: 'node-1' },
        },
        {
          action_type: 'reject_flow',
          label: 'Reject',
          action_payload: { executionId: 'exec-1', nodeId: 'node-1' },
        },
        { action_type: 'dismiss', label: 'Dismiss' },
      ],
    },
    {
      id: 'security-1',
      type: 'security',
      category: 'security',
      title: 'Rotate vault key',
      message: { text: 'A sensitive key is stale', reason: 'rotation' },
      createdAt: '2 hours ago',
      read_at: null,
      status: 'snoozed',
      actions: [
        { action_type: 'rotate_vault', label: 'Rotate', action_payload: { vault_id: 'vault-1' } },
        { action_type: 'snooze', label: 'Snooze' },
        { action_type: 'external_url', label: 'Open', action_payload: { url: 'https://example.test' } },
      ],
    },
    {
      id: 'info-1',
      type: 'info',
      title: 'Background sync complete',
      message: 'All systems are current',
      created_at: 'not a date',
      is_read: true,
      status: 'actioned',
      actions: [],
    },
  ];
}

function createStore(preloadedState = {}) {
  const notifications = notificationSamples();
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-common-coverage-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: {
          id: 'common-user',
          user_id: 'common-user',
          email: 'common@example.com',
          first_name: 'Common',
          last_name: 'Coverage',
          role: 'admin',
          super_user: true,
          groups: ['admin', 'gmi_admin', 'az_pulse_admin'],
        },
      },
      notifications: {
        notifications,
        unreadCount: 2,
        activeTab: 'all',
        currentPage: 1,
        hasMore: false,
        limit: 20,
        totalCount: notifications.length,
        sseConnected: false,
        loading: false,
        error: null,
        pendingActions: {
          'approval-1:reject_flow': 'error',
          'security-1:snooze': 'loading',
        },
      },
      kHub: { tableData: [], resourcesData: [], selectedHubs: [] },
      dashboardChat: { conversations: {}, conversationOrder: [], hydrated: true },
      agentChat: { chats: {} },
      flowChat: { chats: {} },
      canvas: {},
      canvasStudio: {},
      documentViewer: { isOpen: false, zoom: 100, currentPage: 1 },
      flowBuilder: {},
      ...preloadedState,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(store);
  return store;
}

function installBrowserMocks() {
  window.__commonCoverageErrors = [];
  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-common-coverage-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: { id: 'common-user', groups: ['admin', 'gmi_admin'] },
    })
  );

  window.scrollTo = window.scrollTo || (() => {});
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || (() => {});
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || (() => {});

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
      takeRecords() {
        return [];
      }
    };
  }

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {}, readText: async () => 'coverage' },
    });
  }

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input?.url || input || '');
    if (url.startsWith('data:image') || url.endsWith('.png') || url.includes('aziron-logo')) {
      const binary = window.atob(tinyPng.split(',')[1]);
      return new Response(Uint8Array.from(binary, (char) => char.charCodeAt(0)), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    }
    return nativeFetch(input, init);
  };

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

  window.EventSource = class CoverageEventSource {
    constructor() {
      this.readyState = 1;
      this.listeners = {};
      window.setTimeout(() => this.onopen?.({ type: 'open' }), 0);
      window.setTimeout(() => {
        const event = { data: JSON.stringify({ id: 'streamed', title: 'Streamed' }) };
        this.onmessage?.(event);
        (this.listeners.message || []).forEach((listener) => listener(event));
      }, 20);
    }
    addEventListener(type, listener) {
      this.listeners[type] = this.listeners[type] || [];
      this.listeners[type].push(listener);
    }
    removeEventListener(type, listener) {
      this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== listener);
    }
    close() {
      this.readyState = 2;
    }
  };

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) =>
    nativeCreateObjectURL?.(blob) || `blob:common-coverage-${blob?.size || 0}`;
  window.URL.revokeObjectURL = window.URL.revokeObjectURL || (() => {});
}

function Providers({ children, store, route = '/', queryClient }) {
  const client = useMemo(() => queryClient || new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }), [queryClient]);
  return (
    <Provider store={store}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <Boundary>{children}</Boundary>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mount(element, options = {}) {
  const host = document.createElement('section');
  host.dataset.commonCoverage = options.name || 'common';
  host.style.cssText = 'position:relative; width:1280px; min-height:720px; background:white;';
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = options.store || createStore();
  root.render(
    <Providers store={store} route={options.route} queryClient={options.queryClient}>
      {element}
    </Providers>
  );
  await wait(120);
  return {
    host,
    store,
    unmount: async () => {
      root.unmount();
      host.remove();
      await wait(30);
    },
  };
}

async function withMounted(element, options, fn) {
  const mounted = await mount(element, options);
  try {
    return await fn(mounted.host, mounted.store);
  } finally {
    await mounted.unmount();
  }
}

async function exerciseNotifications(summary) {
  const samples = notificationSamples();
  await withMounted(
    <div>
      <NotificationTabs />
      <NotificationActions notification={samples[0]} expanded />
      <NotificationActions notification={samples[1]} expanded />
      <NotificationActions notification={{ ...samples[2], read_at: '2026-06-18T00:00:00Z' }} expanded />
      <NotificationPanel isOpen onClose={() => {}} />
      <AppNotifications />
    </div>,
    { name: 'notifications' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Approve flow execution'), 6000, 'notification panel');
      const tabs = Array.from(host.querySelectorAll('[role="tab"]'));
      for (const tab of tabs) {
        if (await click(tab)) summary.notifications.actions += 1;
      }
      const buttons = Array.from(host.querySelectorAll('button')).slice(0, 16);
      for (const button of buttons) {
        const label = `${textOf(button)} ${button.getAttribute('aria-label') || ''}`.toLowerCase();
        if (label.includes('open') || label.includes('view all')) continue;
        if (await click(button)) summary.notifications.actions += 1;
      }
      keydown(host.querySelector('[role="button"]'), 'Enter');
      keydown(host.querySelector('[role="button"]'), ' ');
      summary.notifications.actions += 2;
    }
  );

  const translate = (key, options) => options?.defaultValue || `${options?.value || ''} ago`;
  [
    null,
    '',
    new Date(Date.now() - 10 * 1000),
    Date.now() - 65 * 1000,
    new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
    new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString(),
    new Date(Date.now() - 500 * 24 * 60 * 60 * 1000).toISOString(),
    'just now',
    '7 minutes ago',
    '2 weeks ago',
    '3 months ago',
    'bad date string',
    { toString: () => 'object-time' },
  ].forEach((value) => {
    formatNotificationTime(value, translate);
    summary.notifications.actions += 1;
  });
}

function LoginHarness() {
  const [values, setValues] = useState({ serverUrl: '', username: '', password: '' });
  const [touched, setTouched] = useState({ serverUrl: true, username: true, password: true });
  const [errors, setErrors] = useState({
    serverUrl: 'Enter a valid URL',
    username: 'Username is required',
    password: 'Password is required',
  });
  const [submitting, setSubmitting] = useState(false);
  return (
    <LoginForm
      values={values}
      errors={errors}
      touched={touched}
      formError={values.username === 'bad_user' ? 'unable to login' : ''}
      isSubmitting={submitting}
      isValid={Object.values(errors).every((error) => !error)}
      showUrlField
      onChange={(event) => {
        const { name, value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: value ? '' : `${name} required` }));
      }}
      onBlur={(event) => setTouched((current) => ({ ...current, [event.target.name]: true }))}
      onSSOLogin={() => {
        window.__commonSsoClicks = (window.__commonSsoClicks || 0) + 1;
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitting(true);
      }}
    />
  );
}

async function exerciseLoginAndProfile(summary) {
  await withMounted(<LoginHarness />, { name: 'login-form' }, async (host) => {
    await waitFor(() => host.querySelector('#username'), 4000, 'login form');
    setValue(host.querySelector('#serverUrl'), 'https://api.example.test');
    setValue(host.querySelector('#username'), 'bad_user');
    setValue(host.querySelector('#password'), 'secret');
    await click(host.querySelector('[aria-label]'));
    await click(host.querySelector('button[type="submit"]'));
    await waitFor(
      () =>
        textOf(host).includes('Authentication') ||
        textOf(host).includes('authInProgress') ||
        !host.querySelector('button[type="submit"]'),
      2000,
      'submit spinner'
    );
    summary.profileLogin.actions += 5;
  });

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  queryClient.setQueryData(GMI_PENDING_ENROLLMENT_QUERY_KEY, {
    pending_enrollment: true,
    enrollment_id: 'enroll-common',
  });
  queryClient.setQueryData(GMI_AGENT_CONFIG_QUERY_KEY, { agent_id: 'agent-policy' });
  queryClient.setQueryData(GMI_ENROLLMENT_PREFILL_QUERY_KEY, {
    policy: { name: 'Common Policy' },
    self_coverage: { sum_insured_amount: 200000 },
    existing_dependents: [{ id: 'dep-1', name: 'Dependent One' }],
    enrollments: [
      {
        id: 'enroll-common',
        enrollment_deadline: '2026-07-15T18:30:00.000Z',
        batch_name: 'common-batch',
        policy: { name: 'Common Policy' },
      },
    ],
  });

  function OutletHarness() {
    return <Outlet context={{ setPolicyOpen: () => { window.__commonPolicyOpen = true; } }} />;
  }

  await withMounted(
    <Routes>
      <Route element={<OutletHarness />}>
        <Route path="/profile/insurance" element={<ProfileInsuranceOverview />} />
        <Route path="/profile/insurance/enrollment" element={<div data-enrollment-route />} />
        <Route path="/profile/insurance/submitted" element={<div data-submitted-route />} />
      </Route>
    </Routes>,
    { name: 'profile-insurance-overview', route: '/profile/insurance', queryClient },
    async (host) => {
      await waitFor(() => textOf(host).includes('Common Policy'), 5000, 'profile overview');
      const buttons = Array.from(host.querySelectorAll('button')).slice(0, 8);
      for (const button of buttons) {
        if (await click(button)) summary.profileLogin.actions += 1;
      }
      summary.profileLogin.actions += 1;
    }
  );
}

async function exerciseFormWizard(summary) {
  await withMounted(
    <VectorDatabaseStep
      values={{ vectorDbIds: [], collectionIds: [], databaseHasCollections: false }}
      errors={{ vectorDbIds: 'Pick a vector database' }}
      showValidation
      onFieldChange={() => {
        summary.formWizard.actions += 1;
      }}
    />,
    { name: 'vector-database-step' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Coverage Knowledge'), 6000, 'vector databases');
      await click(host.querySelector('[data-testid="vector-db-card-db-1"]'));
      await click(host.querySelector('[data-testid="create-database-button"]'));
      await click(findButton(document.body, 'View Collections'));
      summary.formWizard.actions += 3;
    }
  );

  const wizardState = {
    'agent-details': {
      name: 'Coverage Agent',
      description: 'Detailed description',
      llmProvider: 'OpenAI',
      llmModel: 'gpt-coverage',
      systemPrompt: 'Always answer with context.',
    },
    vector: {
      enableKnowledge: true,
      primaryDataSource: 'knowledge-base',
      vectorDbIds: ['db-1'],
      collectionIds: ['col-1', 'col-2'],
      databaseHasCollections: true,
      knowledgeNotes: 'Use policy docs.',
    },
    tools: {
      categoryConfigurations: {
        ticketing: {
          categoryLabel: 'Ticketing',
          selectedToolIds: ['jira_create'],
          configValues: { projectKey: 'AZ', urgent: 'enabled', labels: ['coverage'] },
        },
      },
    },
  };
  await withMounted(<SummaryStep wizardState={wizardState} />, { name: 'summary-step' }, async (host) => {
    await waitFor(() => textOf(host).includes('Coverage Agent'), 3000, 'summary step');
    summary.formWizard.actions += 2;
  });
  await withMounted(<SummaryStep wizardState={{}} />, { name: 'summary-empty' }, async (host) => {
    await waitFor(() => textOf(host).length > 20, 3000, 'empty summary step');
    summary.formWizard.actions += 1;
  });

  const activeTile = {
    category_name: 'ticketing',
    display_name: 'Ticketing',
    tools: [
      {
        id: 'jira_create',
        name: 'jira_create',
        display_name: 'Create Jira ticket',
        defaultValue: true,
        schema: {
          properties: {
            projectKey: { type: 'string', default: 'AZ' },
            urgent: { type: 'boolean', default: false },
          },
          required: ['projectKey'],
        },
      },
      { id: 'jira_read', name: 'jira_read', display_name: 'Read Jira ticket', schema: { properties: {} } },
    ],
  };

  await withMounted(
    <Dialog open>
      <DialogContent>
        <ToolCategoryModalContent
          activeTile={activeTile}
          existingConfiguration={{ configValues: { projectKey: 'COV' } }}
          categoryConfigurations={{}}
          onFieldChange={() => {
            summary.formWizard.actions += 1;
          }}
          onClose={() => {
            summary.formWizard.actions += 1;
          }}
        />
      </DialogContent>
    </Dialog>,
    { name: 'tool-category-modal' },
    async (host) => {
      await waitFor(
        () => textOf(host).includes('Selected tools') || textOf(document.body).includes('Selected tools'),
        3000,
        'tool category modal'
      );
      const controls = Array.from(host.querySelectorAll('button, input')).slice(0, 12);
      for (const control of controls) {
        if (control.tagName === 'INPUT') setValue(control, 'COV');
        await click(control);
        summary.formWizard.actions += 1;
      }
    }
  );

  await withMounted(
    <ToolConfigurationStep
      values={{ rawToolCategories: ['ticketing'], rawAllowedTools: ['jira_create'] }}
      onFieldChange={() => {
        summary.formWizard.actions += 1;
      }}
    />,
    { name: 'tool-configuration-step' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Ticketing'), 6000, 'tool configuration');
      await click(findButton(host, 'Configure'));
      await click(findButton(document.body, 'Save'));
      summary.formWizard.actions += 3;
    }
  );

  await withMounted(
    <div>
      <TileCard
        isSelected
        tile={{ category_name: 'persona', display_name: 'Persona', item_count: 3 }}
        onOpenDialog={() => {
          summary.formWizard.actions += 1;
        }}
        onDeleteConfiguration={() => {
          summary.formWizard.actions += 1;
        }}
      />
      <ConfigurationDialog
        activeTile={activeTile}
        existingConfiguration={null}
        categoryConfigurations={{}}
        onClose={() => {
          summary.formWizard.actions += 1;
        }}
        onFieldChange={() => {
          summary.formWizard.actions += 1;
        }}
      />
      <PersonaStep
        values={{
          tone: 'friendly',
          language: 'en',
          responseLength: 'medium',
          audience: 'Coverage reviewers',
        }}
        errors={{ audience: 'Audience is required' }}
        showValidation
        onFieldChange={() => {
          summary.formWizard.actions += 1;
        }}
      />
      <WorkflowStep
        values={{
          enableTools: true,
          escalationContact: 'coverage@example.com',
          goal: 'Cover workflow branches',
          handoff: 'Hand off when confidence is low',
        }}
        errors={{ goal: 'Goal is required' }}
        showValidation
        onFieldChange={() => {
          summary.formWizard.actions += 1;
        }}
      />
    </div>,
    { name: 'misc-wizard-parts' },
    async (host) => {
      await waitFor(() => textOf(host).length > 10, 3000, 'misc wizard');
      for (const button of Array.from(host.querySelectorAll('button')).slice(0, 12)) {
        await click(button);
        summary.formWizard.actions += 1;
      }
    }
  );

  await exerciseKnowledgeFormUtils(summary);
}

async function exerciseKnowledgeFormUtils(summary) {
  const dispatches = [];
  const dispatch = (action) => {
    dispatches.push(action?.type || String(action));
    return action;
  };
  const formErrors = [];
  const setFormErrors = (value) => formErrors.push(value);
  const good = new File(['coverage'], 'coverage.txt', { type: 'text/plain' });
  const duplicate = { name: 'coverage.txt' };
  const bad = new File(['bad'], 'coverage.exe', { type: 'application/octet-stream' });

  buildCollectionName('Coverage Hub!');
  buildCollectionName('');
  await uploadFiles(new FormData(), 'db-1');
  await delCollnsNdInvalQry('db-1', ['col-1']);
  await handleInput([good], [], dispatch);
  await handleInput([good], [duplicate], dispatch);
  await handleInput([bad], [], dispatch);
  await handleInput([], [], dispatch);

  const form = document.createElement('form');
  const name = document.createElement('input');
  name.name = 'k-h-name';
  name.value = 'Coverage Knowledge Hub';
  const description = document.createElement('input');
  description.name = 'k-h-description';
  description.value = 'Coverage description text';
  form.append(name, description);
  document.body.appendChild(form);
  await handleSubmit({ preventDefault: () => {}, target: form }, [{ id: 'missing-id' }], dispatch, setFormErrors, {
    id: 'db-existing',
  });
  name.value = 'Bad';
  description.value = 'No';
  await handleSubmit({ preventDefault: () => {}, target: form }, [], dispatch, setFormErrors, null);
  form.remove();

  summary.formWizard.actions += dispatches.length + formErrors.length + 6;
}

function HookHarness({ mode }) {
  const agents = useAgents();
  const tools = useDiscoveryTools();
  const stream = useNotificationStream();

  useEffect(() => {
    window.__commonHookResults = window.__commonHookResults || [];
    window.__commonHookResults.push({
      mode,
      agents: agents.agents?.length || 0,
      agentsLoading: agents.isLoading,
      agentsError: agents.error,
      tools: tools.toolCategories?.length || 0,
      toolsLoading: tools.isLoading,
      toolsError: tools.error,
      stream: Boolean(stream),
    });
  }, [agents, tools, stream, mode]);

  return <div data-hook-mode={mode}>{mode}</div>;
}

async function exerciseHooks(summary) {
  await withMounted(<HookHarness mode="success" />, { name: 'hooks-success' }, async () => {
    await waitFor(() => (window.__commonHookResults || []).some((row) => !row.agentsLoading && !row.toolsLoading), 6000, 'hook success');
    summary.hooks.actions += 3;
  });
}

async function exercisePreviews(summary) {
  const file = new File(['not an xlsx but deterministic'], 'coverage.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const docxFile = new File(['not a docx'], 'coverage.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const originalFileReader = window.FileReader;
  window.FileReader = class CoverageFileReader extends originalFileReader {
    readAsArrayBuffer(target) {
      Object.defineProperty(this, 'result', {
        configurable: true,
        value: new Uint8Array([80, 75, 3, 4, 1, 2, 3]).buffer,
      });
      window.setTimeout(() => this.onload?.({ target: this }), 0);
    }
  };

  await withMounted(
    <div className="grid h-[480px] grid-cols-2">
      <DocxPreview />
      <DocxPreview file={docxFile} />
      <DocxPreview fileObj={{ name: 'inline.docx', type: docxFile.type, data: 'bad-base64' }} />
      <ExcelPreview />
      <ExcelPreview file={file} />
    </div>,
    { name: 'preview-renderers' },
    async (host) => {
      await waitFor(() => textOf(host).includes('No file provided') || textOf(host).length > 5, 5000, 'previews');
      await wait(500);
      summary.previews.actions += 6;
    }
  );

  window.FileReader = originalFileReader;
}

export async function exerciseCommonDeepCoverage() {
  installBrowserMocks();
  const summary = {
    notifications: { actions: 0 },
    formWizard: { actions: 0 },
    previews: { actions: 0 },
    hooks: { actions: 0 },
    profileLogin: { actions: 0 },
    errors: [],
  };

  const sections = [
    () => exerciseNotifications(summary),
    () => exerciseLoginAndProfile(summary),
    () => exerciseFormWizard(summary),
    () => exerciseHooks(summary),
    () => exercisePreviews(summary),
  ];

  for (const section of sections) {
    try {
      await section();
    } catch (error) {
      summary.errors.push(error?.message || String(error));
    }
  }

  summary.errors.push(...window.__commonCoverageErrors);
  return summary;
}
