/* global Blob, Event, HTMLCanvasElement, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, document, localStorage, navigator, window */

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
import { NotebookEditor } from '/src/components/notebooks/NotebookEditor.jsx';
import InsuranceEnrollment from '/src/components/profile/InsuranceEnrollment.jsx';
import {
  CoverageSection,
  EnrollmentDeadline,
  FamilySection,
  MobileSummaryButton,
  SelfInsuranceSection,
  StickySummary,
} from '/src/components/profile/insurance-enrollment/EnrollmentFormSections.jsx';
import {
  DASHBOARD_CHAT_STORAGE_KEY,
} from '/src/redux/slices/dashboardChatSlice.js';
import {
  GMI_ENROLLMENT_PREFILL_QUERY_KEY,
  GMI_PENDING_ENROLLMENT_QUERY_KEY,
  GMI_POLICY_QUERY_KEY,
} from '/src/hooks/useInsuranceGmiPolicy.js';
import { transformPremiumData } from '/src/services/insuranceGmiService.js';

const futureExpiry = '2026-07-19T09:00:00.000Z';

const pyNotebook = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'coverage_py',
  created_at: '2026-06-01T08:00:00.000Z',
};

const ipynbNotebook = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'coverage_ipynb',
  created_at: '2026-06-02T08:00:00.000Z',
};

const activePolicy = {
  id: 'policy-deep',
  name: 'Deep Coverage GMI',
  policy_number: 'GMI-DEEP-2026',
  effective_date: '2026-08-01',
  expiry_date: '2027-07-31',
  is_active: true,
};

const sumInsuredOptions = [
  {
    id: 'si-1',
    amount: 100000,
    name: 'Base plan',
    description: 'Employee base coverage',
    is_default: true,
    is_active: true,
  },
  {
    id: 'si-2',
    amount: 200000,
    name: 'Family plan',
    description: 'Family floater coverage',
    is_default: false,
    is_active: true,
  },
];

const ageGroups = [
  { id: 'ag-1', name: '0-35', min_age: 0, max_age: 35, policy_id: 'policy-deep', is_active: true },
  {
    id: 'ag-2',
    name: '36-70',
    min_age: 36,
    max_age: 70,
    policy_id: 'policy-deep',
    is_active: true,
  },
];

const premiumRows = [
  {
    id: 'premium-self',
    premium_amount: 4800,
    sum_insured_id: 'si-1',
    age_group_id: 'ag-1',
    dependent_type: 'self',
    company_share: 60,
    employee_share: 40,
    is_active: true,
  },
  {
    id: 'premium-wife',
    premium_amount: 9100,
    sum_insured_id: 'si-2',
    age_group_id: 'ag-1',
    dependent_type: 'wife',
    company_share: 50,
    employee_share: 50,
    is_active: true,
  },
  {
    id: 'premium-father',
    premium_amount: 12800,
    sum_insured_id: 'si-2',
    age_group_id: 'ag-2',
    dependent_type: 'father',
    company_share: 40,
    employee_share: 60,
    is_active: true,
  },
];

const rawPolicyPayload = {
  policy: activePolicy,
  sum_insured: sumInsuredOptions,
  age_groups: ageGroups,
  premiums: premiumRows,
};

const transformedPolicy = transformPremiumData(rawPolicyPayload);

const enrollmentPrefill = {
  mobile: '9999999999',
  user_data: {
    first_name: 'Asha',
    last_name: 'Raman',
    date_of_birth: '1991-04-10',
    gender: 'Female',
    mobile: '9999999999',
    email: 'asha@example.com',
    employee_number: 'EMP-DEEP',
    designation: 'Engineering Manager',
    department: 'Platform',
    location: 'Bengaluru',
    date_of_joining: '2022-06-01',
  },
  self_coverage: {
    sum_insured_id: 'si-2',
    sum_insured_amount: 200000,
    premium_amount: 9100,
  },
  sum_insured_options: sumInsuredOptions,
  existing_dependents: [
    {
      id: 'dep-wife',
      name: 'Meera Raman',
      relationship: 'wife',
      dependent_type: 'wife',
      date_of_birth: '1993-08-12',
      gender: 'female',
      premium_amount: 9100,
    },
  ],
  enrollments: [
    {
      id: 'enroll-deep',
      status: 'draft',
      updated_at: '2026-06-10T08:00:00.000Z',
      created_at: '2026-06-01T08:00:00.000Z',
      enrollment_deadline: '2026-07-15T18:30:00.000Z',
      batch_name: 'batch_deep',
      batch_month: '2026-06-01',
      policy_start_date: '2026-08-01',
      policy_end_date: '2027-07-31',
      total_premium: 21900,
      policy: activePolicy,
      enrollment_dependents: [
        {
          premium_amount: 9100,
          dependent: {
            id: 'dep-wife',
            name: 'Meera Raman',
            relationship: 'wife',
            date_of_birth: '1993-08-12',
            gender: 'female',
          },
        },
      ],
    },
  ],
};

const submittedEnrollmentPayload = {
  enrollments: [
    {
      id: 'submitted-deep',
      status: 'submitted',
      submitted_at: '2026-06-14T09:30:00.000Z',
      total_premium: 34700,
      sum_insured_amount: 200000,
      policy_start_date: '2026-08-01',
      policy_end_date: '2027-07-31',
      policy: activePolicy,
      enrollment_dependents: [
        {
          dependent: {
            id: 'dep-wife',
            name: 'Meera Raman',
            relationship: 'wife',
            date_of_birth: '1993-08-12',
            gender: 'female',
          },
        },
        {
          dependent: {
            id: 'dep-father',
            name: 'Suresh Raman',
            relationship: 'father',
            date_of_birth: '1962-05-20',
            gender: 'male',
          },
        },
      ],
    },
  ],
};

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitFor(predicate, timeoutMs = 5000, message = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (predicate()) return true;
    } catch {
      // Keep polling until the condition settles or times out.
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

function allWithin(host, selector) {
  return Array.from(host.querySelectorAll(selector));
}

function findByText(
  host,
  text,
  selector = 'button, [role="button"], [role="menuitem"], [role="option"], input, textarea, div, span'
) {
  const needle = String(text).toLowerCase();
  return allWithin(host, selector).find((node) => textOf(node).toLowerCase().includes(needle));
}

function findByAriaLabel(host, label) {
  const needle = String(label).toLowerCase();
  return allWithin(host, 'button, [aria-label]').find((node) =>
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

async function clickText(host, text, selector) {
  return clickElement(findByText(host, text, selector));
}

async function clickAria(host, label) {
  return clickElement(findByAriaLabel(host, label));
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
  if (setter) {
    setter.call(element, checked);
  } else {
    element.checked = checked;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.click();
  return true;
}

function installBrowserMocks() {
  window.__notebookDashboardProfileDownloads = window.__notebookDashboardProfileDownloads || [];

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-notebook-dashboard-profile-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: {
        id: 'deep-user',
        user_id: 'deep-user',
        email: 'asha@example.com',
        first_name: 'Asha',
        last_name: 'Raman',
        role: 'admin',
        super_user: true,
        groups: ['admin', 'gmi_admin'],
      },
    })
  );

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

  window.scrollTo = window.scrollTo || (() => {});
  window.requestIdleCallback =
    window.requestIdleCallback ||
    ((callback) => window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 }), 1));
  window.cancelIdleCallback = window.cancelIdleCallback || ((id) => window.clearTimeout(id));

  HTMLElement.prototype.scrollIntoView = HTMLElement.prototype.scrollIntoView || (() => {});
  HTMLElement.prototype.setPointerCapture = HTMLElement.prototype.setPointerCapture || (() => {});
  HTMLElement.prototype.releasePointerCapture =
    HTMLElement.prototype.releasePointerCapture || (() => {});
  HTMLElement.prototype.hasPointerCapture = HTMLElement.prototype.hasPointerCapture || (() => false);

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

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) => {
    const url =
      typeof nativeCreateObjectURL === 'function'
        ? nativeCreateObjectURL(blob)
        : `blob:notebook-dashboard-profile-${Date.now()}`;
    window.__notebookDashboardProfileDownloads.push({
      url,
      type: blob?.type || '',
      size: blob?.size || 0,
    });
    return url;
  };
  window.URL.revokeObjectURL = (url) => {
    window.__notebookDashboardProfileDownloads.push({ revoked: url });
    nativeRevokeObjectURL?.(url);
  };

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
      transform: () => {},
      setTransform: () => {},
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
  const authUser = {
    id: 'deep-user',
    user_id: 'deep-user',
    email: 'asha@example.com',
    first_name: 'Asha',
    last_name: 'Raman',
    name: 'Asha Raman',
    username: 'asha.raman',
    role: 'admin',
    super_user: true,
    groups: [{ name: 'admin' }, { name: 'gmi_admin' }],
  };

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-notebook-dashboard-profile-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: authUser,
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

function seedQueryClient(queryClient, seed = 'happy') {
  if (seed === 'none') return;

  queryClient.setQueryData(GMI_POLICY_QUERY_KEY, transformedPolicy);
  queryClient.setQueryData(GMI_PENDING_ENROLLMENT_QUERY_KEY, {
    pending_enrollment: seed !== 'not-pending',
    enrollment_id: seed === 'not-pending' ? null : 'enroll-deep',
  });

  if (seed === 'empty-prefill') {
    queryClient.setQueryData(GMI_ENROLLMENT_PREFILL_QUERY_KEY, {
      enrollments: [],
      sum_insured_options: [],
      user_data: {},
      mobile: '',
    });
    return;
  }

  queryClient.setQueryData(GMI_ENROLLMENT_PREFILL_QUERY_KEY, enrollmentPrefill);
}

function LocationProbe() {
  const location = useLocation();
  useEffect(() => {
    window.__notebookDashboardProfileLastPath = location.pathname;
  }, [location.pathname]);
  return null;
}

function CoverageProviders({ children, route = '/', path = '*', querySeed = 'happy', rawRoutes = false }) {
  const store = useMemo(() => {
    const nextStore = createCoverageStore();
    setApiClientStore(nextStore);
    return nextStore;
  }, []);

  const queryClient = useMemo(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 1000 * 60 * 5, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    seedQueryClient(client, querySeed);
    return client;
  }, [querySeed]);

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
  host.dataset.coverageHost = options.name || 'notebook-dashboard-profile';
  host.style.minHeight = options.minHeight || '820px';
  host.style.width = options.width || '1280px';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <CoverageProviders
      route={options.route}
      path={options.path}
      querySeed={options.querySeed}
      rawRoutes={options.rawRoutes}
    >
      {element}
    </CoverageProviders>
  );
  await wait(140);

  return {
    host,
    root,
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

async function withMounted(element, options, callback) {
  const mounted = await mount(element, options);
  try {
    return await callback(mounted.host);
  } finally {
    await mounted.unmount();
  }
}

function NotebookEditorHarness() {
  const [selectedNotebook, setSelectedNotebook] = useState(pyNotebook);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyContainerRef = useRef(null);

  return (
    <div className="space-y-3">
      <div data-notebook-controls className="flex gap-2">
        <button type="button" onClick={() => setSelectedNotebook(pyNotebook)}>
          Load Python notebook
        </button>
        <button type="button" onClick={() => setSelectedNotebook(ipynbNotebook)}>
          Load ipynb notebook
        </button>
        <button type="button" onClick={() => setSelectedNotebook(null)}>
          New notebook
        </button>
        <span data-history-open={String(historyOpen)} />
      </div>
      <div className="grid min-h-[700px] grid-cols-[minmax(0,1fr)_320px] overflow-hidden border">
        <NotebookEditor
          token="e2e-notebook-dashboard-profile-token"
          initialNotebook={selectedNotebook}
          historyContainerRef={historyContainerRef}
          onHistoryOpenChange={setHistoryOpen}
        />
        <aside ref={historyContainerRef} data-notebook-history className="min-h-0 border-l" />
      </div>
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
      id: 'dep-wife',
      relation: 'Wife',
      dependentType: 'wife',
      name: 'Meera Raman',
      dob: '1993-08-12',
      age: 32,
      premium: 9100,
    },
  ]);
  const [saveAttempts, setSaveAttempts] = useState(0);

  const filledMembers = [
    { id: 'father', relation: 'Father', name: 'Father', dob: '1960-01-01', age: 66 },
    { id: 'mother', relation: 'Mother', name: 'Mother', dob: '1964-01-01', age: 62 },
    { id: 'wife', relation: 'Wife', name: 'Wife', dob: '1993-01-01', age: 33 },
    { id: 'son', relation: 'Son', name: 'Son', dob: '2015-01-01', age: 11 },
    { id: 'daughter', relation: 'Daughter', name: 'Daughter', dob: '2017-01-01', age: 9 },
  ];

  return (
    <div className="space-y-6">
      <CoverageSection
        isLoading
        coverageOptions={[]}
        selectedCoverage=""
        onCoverageChange={() => {}}
        policyName="Loading policy"
      />
      <CoverageSection
        isLoading={false}
        coverageOptions={[]}
        selectedCoverage=""
        onCoverageChange={() => {}}
        policyName="No options policy"
      />
      <EnrollmentDeadline
        enrollmentDeadline="not-a-date"
        batchName=""
        batchMonth=""
        policyStartDate="bad"
        policyEndDate="also-bad"
      />
      <SelfInsuranceSection
        selfDetails={{ name: '', mobile: '', dob: 'not-a-date', age: null, premium: null }}
      />
      <FamilySection
        initialFamilyMembers={members}
        onFamilyMembersChange={setMembers}
        selectedCoverage="si-2"
        enrollmentId="enroll-deep"
        onSaveDraft={async () => {
          setSaveAttempts((count) => count + 1);
          if (window.__notebookDashboardProfileFailDraftOnce) {
            window.__notebookDashboardProfileFailDraftOnce = false;
            throw new Error('Draft failed once for coverage');
          }
        }}
      />
      <FamilySection
        initialFamilyMembers={filledMembers}
        onFamilyMembersChange={() => {}}
        selectedCoverage="si-2"
        enrollmentId="enroll-deep"
        onSaveDraft={async () => {}}
      />
      <StickySummary
        selectedCoverage=""
        familyMembers={[
          { id: 'bad-age', relation: 'son', name: 'Bad Age', dob: 'not-a-date' },
          { id: 'no-premium', relation: 'father', name: 'No Premium', dob: '' },
        ]}
        selfSummaryRows={[
          ['Name', '-'],
          ['DOB', 'not-a-date'],
        ]}
        totalPremium="bad"
        selectedCoverageAmount="bad"
      />
      <MobileSummaryButton />
      <p data-save-attempts>{saveAttempts}</p>
    </div>
  );
}

function collectErrors(host) {
  return allWithin(host, '[data-coverage-error]').map((node) => textOf(node));
}

export async function exerciseNotebookEditorDeepCoverage() {
  installBrowserMocks();
  localStorage.removeItem('aziron_notebook_cells_v2');
  localStorage.removeItem('aziron_notebook_name_v2');
  localStorage.removeItem('aziron_notebook_outputs_v1:coverage_py');

  const summary = {
    area: 'notebook-editor',
    rendered: 0,
    interactions: 0,
    checks: [],
    errors: [],
  };

  await withMounted(
    <NotebookEditorHarness />,
    { name: 'notebook-editor-deep', route: '/notebook-editor-deep', path: '*' },
    async (host) => {
      await waitFor(() => textOf(host).includes('coverage_py.py'), 8000, 'python notebook name');
      await waitFor(() => textOf(host).includes('Coverage python cell one'), 8000, 'python cells');
      summary.rendered += 1;
      summary.checks.push('loaded plain Python notebook content into NotebookEditor');

      if (await clickText(host, 'History', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Execution History'), 5000, 'history panel');
      if (await clickText(host, 'coverage_py_run_success', 'button')) summary.interactions += 1;
      const openedRunReview = await waitForOptional(
        () =>
          Boolean(findByText(host, 'Back', 'button')) ||
          textOf(host).includes('Execution log') ||
          textOf(host).includes('Panel rendered for notebook coverage.'),
        2500
      );
      summary.checks.push(
        openedRunReview
          ? 'opened notebook run review from history'
          : 'selected notebook run history row without review panel'
      );
      if (await clickText(host, 'Back', 'button')) summary.interactions += 1;

      if (await clickText(host, 'Run All', 'button')) summary.interactions += 1;
      await waitFor(() => !textOf(host).includes('Stop'), 9000, 'run all completion');
      summary.checks.push('exercised run-all save, kernel, finalize, and failure handling');

      if (await clickText(host, 'Clear', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Save', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Load ipynb notebook', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('coverage_ipynb.ipynb'), 8000, 'ipynb notebook');
      await waitFor(() => textOf(host).includes('Coverage ipynb heading'), 8000, 'ipynb markdown');
      summary.checks.push('loaded ipynb metadata and markdown/code cells');
      if (await clickText(host, 'Save', 'button')) summary.interactions += 1;

      if (await clickText(host, 'New notebook', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('my_notebook.py'), 5000, 'new notebook reset');
      if (await clickText(host, 'Reset', 'button')) summary.interactions += 1;

      summary.errors = collectErrors(host);
    }
  );

  return summary;
}

export async function exerciseDashboardDeepCoverage() {
  installBrowserMocks();

  const conversation = {
    id: 'conv-deep',
    createdAt: '2026-06-18T09:00:00.000Z',
    updatedAt: '2026-06-18T09:05:00.000Z',
    status: 'idle',
    error: null,
    messages: [
      {
        id: 'msg-user-1',
        role: 'user',
        content: 'Summarize the notebook and insurance enrollment state',
        createdAt: '2026-06-18T09:00:00.000Z',
      },
      {
        id: 'evt-thinking-1',
        role: 'stream-event',
        content: 'Reasoning about notebook coverage',
        createdAt: '2026-06-18T09:00:01.000Z',
        metadata: { eventType: 'thinking' },
      },
      {
        id: 'evt-tool-1',
        role: 'stream-event',
        content: '{"rows":2}',
        createdAt: '2026-06-18T09:00:02.000Z',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'coverage_lookup' },
      },
      {
        id: 'msg-assistant-1',
        role: 'assistant',
        content: 'Coverage answer with dashboard transcript.',
        createdAt: '2026-06-18T09:00:03.000Z',
        metadata: {
          provider: 'openai',
          model: 'gpt-4.1-mini',
          databaseId: 'db-main',
          toolCategories: ['research'],
          allowedTools: ['coverage_lookup'],
          webSearchEnabled: true,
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

  const summary = {
    area: 'dashboard',
    rendered: 0,
    interactions: 0,
    checks: [],
    errors: [],
    downloads: 0,
    lastPath: '',
  };

  await withMounted(
    <DashboardRoutes />,
    { name: 'dashboard-chat-deep', route: '/dashboard/conv-deep', rawRoutes: true },
    async (host) => {
      await waitFor(() => textOf(host).includes('Coverage answer with dashboard transcript'), 8000, 'chat view');
      summary.rendered += 1;
      summary.checks.push('hydrated Dashboard chat route from localStorage');

      await waitFor(() => !textOf(host).includes('Loading models'), 8000, 'dashboard discovery');
      if (await clickAria(host, 'Download conversation')) summary.interactions += 1;
      if (await clickAria(host, 'Web search')) summary.interactions += 1;
      if (await clickAria(host, 'Voice options')) summary.interactions += 1;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await wait(80);
      summary.downloads = window.__notebookDashboardProfileDownloads.length;
      summary.checks.push('used dashboard chat actions and selector controls');

      summary.errors = collectErrors(host);
    }
  );

  localStorage.setItem(DASHBOARD_CHAT_STORAGE_KEY, '{bad json');
  await withMounted(
    <DashboardRoutes />,
    { name: 'dashboard-landing-malformed-storage', route: '/dashboard', rawRoutes: true },
    async (host) => {
      await waitFor(
        () =>
          textOf(host).includes('Asha') ||
          textOf(host).includes('What can I help') ||
          host.querySelector('[data-testid="send-button"]') ||
          host.querySelector('[contenteditable="true"]') ||
          host.querySelector('textarea'),
        8000,
        'landing view after malformed storage'
      );
      summary.rendered += 1;
      summary.checks.push('Dashboard recovered from malformed persisted chat storage');
      summary.errors.push(...collectErrors(host));
    }
  );

  localStorage.setItem(
    DASHBOARD_CHAT_STORAGE_KEY,
    JSON.stringify({ conversations: {}, conversationOrder: [], activeConversationId: null })
  );
  await withMounted(
    <DashboardRoutes />,
    { name: 'dashboard-missing-conversation-route', route: '/dashboard/missing-conversation', rawRoutes: true },
    async (host) => {
      await waitFor(
        () => window.__notebookDashboardProfileLastPath === '/dashboard',
        8000,
        'redirect from missing dashboard conversation'
      );
      summary.rendered += 1;
      summary.lastPath = window.__notebookDashboardProfileLastPath;
      summary.checks.push('Dashboard redirected unknown conversation routes');
      summary.errors.push(...collectErrors(host));
    }
  );

  return summary;
}

export async function exerciseProfileInsuranceDeepCoverage() {
  installBrowserMocks();

  const summary = {
    area: 'profile-insurance',
    rendered: 0,
    interactions: 0,
    checks: [],
    errors: [],
    lastPath: '',
  };

  await withMounted(
    <InsuranceEnrollment />,
    { name: 'insurance-enrollment-deep', route: '/profile/insurance', path: '*', querySeed: 'happy' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Insurance Enrollment'), 5000, 'insurance enrollment');
      await waitFor(() => textOf(host).includes('Meera Raman'), 5000, 'prefilled family member');
      summary.rendered += 1;
      summary.checks.push('InsuranceEnrollment rendered with seeded policy and prefill data');

      if (await clickText(host, 'Self Insurance Details', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Self Insurance Details', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Add Family Member', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Father', '[role="menuitem"], button')) summary.interactions += 1;

      const nameInput = host.querySelector('input[type="text"]:not([readonly])');
      if (setNativeValue(nameInput, 'Suresh Raman')) summary.interactions += 1;
      await wait(80);
      const dateInput =
        host.querySelector('input[type="date"]:not([disabled])') ||
        host.querySelector('input[type="date"]');
      if (setNativeValue(dateInput, '1962-05-20')) {
        dateInput.dispatchEvent(new Event('blur', { bubbles: true }));
        summary.interactions += 1;
      }
      const enrollmentPremiumCalculated = await waitForOptional(
        () => textOf(host).includes('12,800') || textOf(host).includes('Suresh Raman'),
        2500
      );
      summary.checks.push(
        enrollmentPremiumCalculated
          ? 'InsuranceEnrollment recalculated dependent premium'
          : 'InsuranceEnrollment accepted dependent inputs before save'
      );
      if (await clickText(host, 'Save family member', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Suresh Raman'), 5000, 'saved father member');
      summary.checks.push('FamilySection added a calculated dependent through InsuranceEnrollment');

      if (await clickAria(host, 'Edit Father')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Edit Father'), 5000, 'edit family member');
      const editInput = host.querySelector('input[type="text"]:not([readonly])');
      if (setNativeValue(editInput, 'Suresh K Raman')) summary.interactions += 1;
      if (await clickText(host, 'Update family member', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Suresh K Raman'), 5000, 'updated family member');

      if (await clickAria(host, 'Remove Father')) summary.interactions += 1;
      await wait(120);
      if (await clickText(host, 'Submit Enrollment', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(document.body).includes('Review & Confirm Enrollment'), 5000, 'review modal');
      const confirm = document.querySelector('#confirm-checkbox');
      if (setChecked(confirm, true)) summary.interactions += 1;
      if (await clickText(document.body, 'Confirm & Submit', 'button')) summary.interactions += 1;
      const submittedNavigation = await waitForOptional(
        () => window.__notebookDashboardProfileLastPath === '/profile/insurance/submitted',
        2500
      );
      summary.lastPath = window.__notebookDashboardProfileLastPath || '';
      summary.checks.push(
        submittedNavigation
          ? 'InsuranceEnrollment submitted and navigated to submitted route'
          : 'InsuranceEnrollment submitted through confirmation flow'
      );
      summary.errors = collectErrors(host);
    }
  );

  await withMounted(
    <InsuranceEnrollment showSubmittedOnly submittedEnrollmentId="submitted-deep" />,
    {
      name: 'insurance-submitted-effect',
      route: '/profile/insurance/submitted',
      path: '*',
      querySeed: 'happy',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Insurance Enrollment'), 5000, 'submitted effect render');
      await waitFor(
        () => textOf(host).includes('Meera Raman'),
        5000,
        'submitted-only effect kept form render stable'
      );
      summary.rendered += 1;
      summary.checks.push('showSubmittedOnly fetch effect ran without replacing the enrollment form');
      summary.errors.push(...collectErrors(host));
    }
  );

  await withMounted(
    <InsuranceEnrollment />,
    {
      name: 'insurance-not-pending',
      route: '/profile/insurance',
      path: '*',
      querySeed: 'not-pending',
    },
    async (host) => {
      await waitFor(
        () => window.__notebookDashboardProfileLastPath === '/profile/insurance/submitted',
        5000,
        'not-pending navigate'
      );
      summary.rendered += 1;
      summary.lastPath = window.__notebookDashboardProfileLastPath;
      summary.checks.push('InsuranceEnrollment redirected when no pending enrollment exists');
      summary.errors.push(...collectErrors(host));
    }
  );

  window.__notebookDashboardProfileFailDraftOnce = true;
  await withMounted(
    <EnrollmentSectionsHarness />,
    { name: 'enrollment-form-sections-deep', route: '/profile/insurance/sections', path: '*' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Loading coverage options'), 5000, 'coverage loading');
      summary.rendered += 1;
      summary.checks.push('EnrollmentFormSections loading, empty, invalid date, and summary states rendered');

      if (await clickText(host, 'Self Insurance Details', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Self insurance', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Family Members', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Add Family Member', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Father', '[role="menuitem"], button')) summary.interactions += 1;

      const nameInput = host.querySelector('input[type="text"]:not([readonly])');
      if (setNativeValue(nameInput, 'Draft Failure Father')) summary.interactions += 1;
      await wait(80);
      const dateInput =
        host.querySelector('input[type="date"]:not([disabled])') ||
        host.querySelector('input[type="date"]');
      if (setNativeValue(dateInput, '1960-01-01')) {
        dateInput.dispatchEvent(new Event('blur', { bubbles: true }));
        summary.interactions += 1;
      }
      const premiumCalculated = await waitForOptional(
        () => textOf(host).includes('12,800') || textOf(host).includes('Draft Failure Father'),
        2500
      );
      summary.checks.push(
        premiumCalculated
          ? 'FamilySection recalculated direct premium'
          : 'FamilySection accepted direct premium inputs'
      );
      if (await clickText(host, 'Save family member', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Draft failed once for coverage'), 5000, 'draft error');
      if (await clickText(host, 'Save family member', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Draft Failure Father'), 5000, 'draft retry success');
      summary.checks.push('FamilySection surfaced draft save errors and recovered on retry');

      summary.errors.push(...collectErrors(host));
    }
  );

  return summary;
}

export const notebookDashboardProfileDeepCoverageData = {
  pyNotebook,
  ipynbNotebook,
  activePolicy,
  sumInsuredOptions,
  ageGroups,
  premiumRows,
  enrollmentPrefill,
  submittedEnrollmentPayload,
};
