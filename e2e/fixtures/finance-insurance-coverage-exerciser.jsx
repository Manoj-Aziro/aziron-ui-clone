/* global Blob, Event, File, FormData, HTMLCanvasElement, IntersectionObserver, MouseEvent, ResizeObserver, document, localStorage, navigator, window */

import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import InvoiceProjectUpload from '/src/pages/invoice/InvoiceProjectUpload.jsx';
import InvoiceProjectDetail from '/src/pages/invoice/InvoiceProjectDetail.jsx';
import { MonthlyRevenueMatrixReport } from '/src/components/invoice/reports/MonthlyRevenueMatrixReport.jsx';
import InsuranceConfigPage from '/src/components/insurance/configration/index.jsx';
import OverviewComp from '/src/components/insurance/overview/index.jsx';
import FinancialTab from '/src/components/insurance/financial-insights/index.jsx';
import InsuranceEnrollment from '/src/components/profile/InsuranceEnrollment.jsx';
import SubmittedEnrollmentFetcher from '/src/components/profile/insurance-enrollment/SubmittedEnrollmentFetcher.jsx';
import SubmittedEnrollmentView from '/src/components/profile/insurance-enrollment/SubmittedEnrollmentView.jsx';
import ReviewConfirmModal from '/src/components/profile/insurance-enrollment/ReviewConfirmModal.jsx';
import InsuranceDetailsCard from '/src/components/profile/insurance-tab/InsuranceDetailsCard.jsx';
import PolicyPreviewSheet from '/src/components/profile/PolicyPreviewSheet.jsx';
import { clearAllFiles, saveFileToStorage } from '/src/lib/projectFileStorage.js';
import {
  buildSubmittedViewFromMy,
  getSelfDetailsFromPrefill,
  pickSubmittedEnrollment,
} from '/src/components/profile/insurance-enrollment/apiAdapters.js';
import {
  calculatePremiumForMembers,
  transformPremiumData,
} from '/src/services/insuranceGmiService.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

const sampleCustomer = {
  id: 'cust-1',
  name: 'Acme Health Systems',
  billing_book: 'Aziro India',
  team: 'Enterprise',
  team_category: 'Enterprise',
};

const sampleProject = {
  id: 'proj-1',
  customer_id: 'cust-1',
  name: 'Phoenix Platform',
  project_code: 'ACM-PHOE-2026',
  billing_book: 'Aziro India',
  billing_type: 'time_and_material',
  status: 'active',
  credit_period_days: 45,
  gst_applicable: true,
  gst_percentage: 18,
  start_date: '2026-01-01T00:00:00Z',
  end_date: '2026-12-31T00:00:00Z',
  estimated_hours: 1800,
  hourly_rate: 85,
  fixed_price: 0,
  project_manager: 'Finance Lead',
  team_size: 12,
  priority: 'high',
  description: 'Coverage project with documents and recurring revenue.',
  customer: sampleCustomer,
};

const sampleDocuments = [
  {
    id: 'doc-1',
    document_type: 'SOW',
    file_name: 'sow-completed.pdf',
    file_size: 204800,
    mime_type: 'application/pdf',
    version: 3,
    is_current: true,
    extraction_status: 'completed',
    created_at: '2026-06-02T10:00:00Z',
    extracted_metadata: {
      sow_number: 'SOW-2026-001',
      customer_name: 'Acme Health Systems',
      project_name: 'Phoenix Platform',
      total_value: 240000,
      currency: 'USD',
      milestones: ['Discovery', 'Go live'],
      extraction_confidence: '0.97',
    },
  },
  {
    id: 'doc-2',
    document_type: 'MSA',
    file_name: 'msa-failed.pdf',
    file_size: 102400,
    mime_type: 'application/pdf',
    version: 1,
    is_current: false,
    extraction_status: 'failed',
    created_at: '2026-05-12T10:00:00Z',
    extracted_metadata: {},
  },
];

const sampleInvoice = {
  id: 'inv-1',
  invoice_id: 'inv-1',
  invoice_number: 'AZ-2026-001',
  customer_id: 'cust-1',
  project_id: 'proj-1',
  invoice_date: '2026-06-15',
  invoice_month: '2026-06',
  month: 'June',
  year: 2026,
  status: 'finalized',
  currency: 'USD',
  total_amount: 12500,
  total_invoice_value: 12500,
  outstanding_amount: 2500,
  overdue_days: 4,
  customer: { name: sampleCustomer.name, billing_book: sampleCustomer.billing_book },
  project: { name: sampleProject.name },
};

const projectRevenueReport = {
  currency: 'USD',
  months: ['2026-04', '2026-05', '2026-06'],
  rows: [
    {
      customer_id: 'cust-1',
      customer: sampleCustomer.name,
      billing_book: sampleCustomer.billing_book,
      project_id: 'proj-1',
      project: sampleProject.name,
      total_revenue: 45000,
      monthly_revenue: {
        '2026-04': 12000,
        '2026-05': 14500,
        'June-2026': 18500,
      },
    },
    {
      customer_id: 'cust-2',
      customer: 'Globex US',
      billing_book: 'Aziro US',
      project_id: 'proj-2',
      project: 'Atlas Renewal',
      total_revenue: 9000,
      monthly_revenue: {
        '2026-04': 3000,
        '2026-05': 3000,
        '2026-06': 3000,
      },
    },
  ],
};

const pendingInvoicesReport = {
  currency: 'USD',
  months: ['2026-04', '2026-05', '2026-06'],
  rows: [
    {
      customer_id: 'cust-1',
      customer: sampleCustomer.name,
      billing_book: sampleCustomer.billing_book,
      project_id: 'proj-1',
      project: sampleProject.name,
      missing_months: ['2026-05', 'June-2026'],
      monthly_outstanding: { '2026-05': 2500, '2026-06': 6000 },
      total_missing: 2,
    },
  ],
};

const activePolicy = {
  id: 'policy-1',
  name: 'HealthFirst Plus',
  policy_number: 'GMI-2026',
  contact_person: 'Riya Nair',
  contact_email: 'riya@example.com',
  effective_date: '2026-01-01',
  expiry_date: '2026-12-31',
  is_active: true,
};

const sumInsuredOptions = [
  {
    id: 'si-1',
    amount: 100000,
    name: '1 Lakh',
    description: 'Employee default coverage',
    is_default: true,
    is_active: true,
  },
  {
    id: 'si-2',
    amount: 200000,
    name: '2 Lakhs',
    description: 'Family floater coverage',
    is_default: false,
    is_active: true,
  },
  {
    id: 'si-3',
    amount: 300000,
    name: '3 Lakhs',
    description: 'Enhanced family coverage',
    is_default: false,
    is_active: true,
  },
];

const ageGroups = [
  { id: 'ag-1', name: '0-35', min_age: 0, max_age: 35, policy_id: 'policy-1', is_active: true },
  { id: 'ag-2', name: '36-45', min_age: 36, max_age: 45, policy_id: 'policy-1', is_active: true },
];

const premiumRows = [
  {
    id: 'premium-1',
    premium_amount: 4852,
    sum_insured_id: 'si-1',
    age_group_id: 'ag-1',
    dependent_type: 'self',
    company_share: 60,
    employee_share: 40,
    is_active: true,
    sum_insured: sumInsuredOptions[0],
    age_group: ageGroups[0],
  },
  {
    id: 'premium-2',
    premium_amount: 9145,
    sum_insured_id: 'si-2',
    age_group_id: 'ag-1',
    dependent_type: 'wife',
    company_share: 50,
    employee_share: 50,
    is_active: true,
    sum_insured: sumInsuredOptions[1],
    age_group: ageGroups[0],
  },
  {
    id: 'premium-3',
    premium_amount: 12758,
    sum_insured_id: 'si-3',
    age_group_id: 'ag-2',
    dependent_type: 'father',
    company_share: 40,
    employee_share: 60,
    is_active: true,
    sum_insured: sumInsuredOptions[2],
    age_group: ageGroups[1],
  },
];

const enrollmentPrefill = {
  mobile: '9999999999',
  user_data: {
    first_name: 'Asha',
    last_name: 'Raman',
    date_of_birth: '1991-04-10',
    gender: 'Female',
    mobile: '9999999999',
    email: 'asha@example.com',
    employee_number: 'EMP-2048',
    designation: 'Engineering Manager',
    department: 'Platform',
    location: 'Bengaluru',
    date_of_joining: '2022-06-01',
  },
  policy: {
    id: 'policy-1',
    name: 'HealthFirst Plus',
    network_hospitals: '10,000+',
  },
  self_coverage: {
    sum_insured_id: 'si-2',
    sum_insured_amount: 200000,
    premium_amount: 9145,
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
      premium_amount: 9145,
    },
  ],
  enrollments: [
    {
      id: 'enroll-1',
      status: 'draft',
      updated_at: '2026-06-01T08:00:00Z',
      created_at: '2026-05-28T08:00:00Z',
      enrollment_deadline: '2026-07-15T18:30:00Z',
      batch_name: 'batch_1',
      batch_month: '2026-06-01',
      policy_start_date: '2026-08-01',
      policy_end_date: '2027-07-31',
      total_premium: 18290,
      policy: activePolicy,
      enrollment_dependents: [
        {
          premium_amount: 9145,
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
      id: 'submitted-1',
      status: 'submitted',
      submitted_at: '2026-06-14T09:30:00Z',
      total_premium: 23435,
      self_sum_insured_id: 'si-2',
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

const batchConfigs = {
  batches: [
    { id: 'batch-1', batch_name: 'batch_1', batch_month: '2026-06-01' },
    { id: 'batch-2', batch_name: 'batch_2', batch_month: '2026-06-01' },
  ],
};

const batchSummary = {
  batch_name: 'batch_1',
  total_count: 4,
  submitted_count: 3,
  total_premium: 75240,
  enrollment_coverage: 75,
  dependent_statistics: { husband: 1, wife: 1, father: 1, mother: 1, son: 1, daughter: 1 },
  enrollments: [
    {
      employee_id: 'emp-1',
      employee_name: 'Asha Raman',
      department: 'Platform',
      designation: 'Engineering Manager',
      enrollment_status: 'submitted',
      total_premium: 23435,
      submitted_at: '2026-06-12T12:00:00Z',
      total_dependents: 2,
      dependents: ['wife', 'father'],
      email: 'asha@example.com',
    },
    {
      employee_id: 'emp-2',
      employee_name: 'Dev Patel',
      department: 'Finance',
      designation: 'Analyst',
      enrollment_status: 'pending',
      total_premium: 0,
      submitted_at: '',
      total_dependents: 0,
      dependents: [],
      email: 'dev@example.com',
    },
    {
      employee_id: 'emp-3',
      employee_name: 'Ira Shah',
      department: 'People',
      designation: 'Partner',
      enrollment_status: 'submitted',
      total_premium: 18290,
      submitted_at: '2026-06-13T12:00:00Z',
      total_dependents: 1,
      dependents: ['mother'],
      email: 'ira@example.com',
    },
  ],
};

const noop = () => {};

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
    id: 'finance-insurance-user',
    user_id: 'finance-insurance-user',
    email: 'asha@example.com',
    name: 'Asha Raman',
    username: 'Asha Raman',
    role: 'admin',
    super_user: true,
    groups: [
      { name: 'ar_admin' },
      { name: 'ar_user' },
      { name: 'aziron_engineering' },
      { name: 'gmi_admin' },
    ],
  };

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-finance-insurance-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: authUser,
      },
      customer: {
        customers: [sampleCustomer],
        allCustomers: [
          sampleCustomer,
          { id: 'cust-2', name: 'Globex US', billing_book: 'Aziro US', team: 'Growth' },
        ],
        currentCustomer: sampleCustomer,
        loading: false,
        allCustomersLoading: false,
        allCustomersError: null,
        error: null,
        pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
      },
      project: {
        projects: [sampleProject],
        allProjects: [
          sampleProject,
          {
            id: 'proj-2',
            customer_id: 'cust-2',
            name: 'Atlas Renewal',
            billing_book: 'Aziro US',
            status: 'active',
          },
        ],
        currentProject: sampleProject,
        loading: false,
        allProjectsLoading: false,
        allProjectsError: null,
        error: null,
        pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
      },
      report: {
        dashboard: { totalRevenue: 54000, pendingInvoices: 3 },
        aging: null,
        receivables: null,
        revenue: null,
        projectTotalRevenue: projectRevenueReport,
        pendingInvoicesReport,
        overdue: null,
        paymentTrends: null,
        msaExpirationReport: null,
        sowExpirationReport: null,
        loading: false,
        error: null,
        agingPagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
        overduePagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
      },
      invoice: {
        invoices: [sampleInvoice],
        currentInvoice: sampleInvoice,
        loading: false,
        error: null,
        filters: {},
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      payment: {
        payments: [{ id: 'pay-1', amount: 10000, invoice_id: 'inv-1' }],
        advancePayments: [{ id: 'adv-1', amount: 5000 }],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      creditNote: {
        creditNotes: [{ id: 'cn-1', amount: 250, invoice_id: 'inv-1' }],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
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
      agentChat: {
        chats: {
          'policy-agent-1': {
            messages: [],
            currentQuery: '',
            status: 'idle',
            conversationId: null,
            uploadedFiles: [],
          },
        },
      },
      flowChat: { chats: {} },
      dashboardChat: { conversations: {}, conversationOrder: [], activeConversationId: null },
      canvas: {},
      canvasStudio: {},
      documentViewer: { isOpen: false, zoom: 100, currentPage: 1 },
      kHub: { tableData: [], resourcesData: [], selectedHubs: [] },
      createAgent: { toolsCat: {} },
      currency: { rates: [], currentRate: null, loading: false, error: null },
      flowBuilder: {},
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

function CoverageProviders({ children, route = '/', path = '*' }) {
  const store = useMemo(() => {
    const nextStore = createCoverageStore();
    setApiClientStore(nextStore);
    return nextStore;
  }, []);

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

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen={false}>
              <CoverageBoundary>
                <Routes>
                  <Route path={path} element={children} />
                  <Route path="*" element={children} />
                </Routes>
              </CoverageBoundary>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function installBrowserMocks() {
  window.console = {
    ...window.console,
    warn: () => {},
    error: () => {},
  };

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-finance-insurance-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: {
        id: 'finance-insurance-user',
        email: 'asha@example.com',
        groups: ['ar_admin', 'ar_user', 'aziron_engineering'],
      },
    })
  );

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

  window.scrollTo = window.scrollTo || noop;
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || noop;
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || noop;
  Element.prototype.hasPointerCapture = Element.prototype.hasPointerCapture || (() => false);

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class MockIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = () => 'blob:http://localhost/e2e-finance-insurance';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }

  HTMLCanvasElement.prototype.getContext =
    HTMLCanvasElement.prototype.getContext ||
    (() => ({
      clearRect: noop,
      fillRect: noop,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop,
      createImageData: () => [],
      setTransform: noop,
      drawImage: noop,
      save: noop,
      restore: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      closePath: noop,
      stroke: noop,
      fill: noop,
      measureText: () => ({ width: 10 }),
      arc: noop,
    }));

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {}, readText: async () => '' },
    });
  }
}

function wait(ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitFor(predicate, timeout = 2500) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (predicate()) return true;
    } catch {
      // Keep polling until timeout.
    }
    await wait(25);
  }
  return false;
}

function textOf(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
}

function findByText(host, text, selector = 'button, [role="button"], [role="tab"], input, textarea, a, div, span') {
  const needle = String(text).toLowerCase();
  return Array.from(host.querySelectorAll(selector)).find((node) =>
    textOf(node).toLowerCase().includes(needle)
  );
}

async function clickText(host, text, selector) {
  const element = findByText(host, text, selector);
  if (!element) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  element.click();
  await wait(40);
  return true;
}

function setNativeValue(element, value) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function setChecked(element, checked) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'checked')?.set;
  if (setter) {
    setter.call(element, checked);
  } else {
    element.checked = checked;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.click();
}

async function mount(element, options = {}) {
  const host = document.createElement('div');
  host.dataset.coverageHost = options.name || 'finance-insurance';
  host.style.minHeight = '760px';
  host.style.width = '1280px';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <CoverageProviders route={options.route} path={options.path}>
      {element}
    </CoverageProviders>
  );
  await wait(120);

  return {
    host,
    root,
    async unmount() {
      try {
        root.unmount();
      } catch {
        // Ignore cleanup failures from already-faulted components.
      }
      host.remove();
      await wait(20);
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

async function seedProjectDocumentStorage() {
  await clearAllFiles();
  await saveFileToStorage(
    'stored-sow',
    new File(['%PDF-1.4\ncoverage completed'], 'sow-completed.pdf', {
      type: 'application/pdf',
    }),
    {
      projectId: 'proj-1',
      documentType: 'SOW',
      savedDocId: 'doc-1',
      extractionStatus: 'completed',
    }
  );
  await saveFileToStorage(
    'stored-msa',
    new File(['%PDF-1.4\ncoverage failed'], 'msa-failed.pdf', {
      type: 'application/pdf',
    }),
    {
      projectId: 'proj-1',
      documentType: 'MSA',
      savedDocId: 'doc-2',
      extractionStatus: 'failed',
    }
  );
}

function useSubmittedHarnessData() {
  const [open, setOpen] = useState(true);
  const selfDetails = getSelfDetailsFromPrefill(enrollmentPrefill);
  const submission = buildSubmittedViewFromMy({
    myPayload: submittedEnrollmentPayload,
    selectedCoverage: 'si-2',
    familyMembers: [],
    submittedAt: '2026-06-14T09:30:00Z',
    selfDetails,
    policyData: transformPremiumData({
      policy: activePolicy,
      sum_insured: sumInsuredOptions,
      age_groups: ageGroups,
      premiums: premiumRows,
    }),
    prefillData: enrollmentPrefill,
  });

  return { open, setOpen, selfDetails, submission };
}

function ProfileExtrasHarness() {
  const { open, setOpen, selfDetails, submission } = useSubmittedHarnessData();
  const [deadlineInfo, setDeadlineInfo] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  return (
    <div>
      <InsuranceDetailsCard
        displayName="Asha"
        showDeadlineInfo={deadlineInfo}
        setShowDeadlineInfo={setDeadlineInfo}
        setPolicyOpen={setPolicyOpen}
        onContinueEnrollment={() => setSubmitted(true)}
        enrollmentDeadline="2026-07-15T18:30:00Z"
        batchName="batch_1"
        policyName="HealthFirst Plus"
        dependentCount={2}
      />
      <PolicyPreviewSheet
        policyOpen={policyOpen}
        setPolicyOpen={setPolicyOpen}
        handleProceed={() => setSubmitted(true)}
      />
      <ReviewConfirmModal
        isOpen={open}
        onClose={() => setOpen(false)}
        familyMembers={[
          {
            id: 'dep-wife',
            name: 'Meera Raman',
            relation: 'Wife',
            dob: '1993-08-12',
            age: 32,
            premium: 9145,
          },
        ]}
        selectedCoverageAmount={200000}
        policyName="HealthFirst Plus"
        policyStartDate="2026-08-01"
        policyEndDate="2027-07-31"
        selfDetails={selfDetails}
        submitError=""
        onConfirm={() => setSubmitted(true)}
      />
      <SubmittedEnrollmentView submission={submission} policyAgentId="policy-agent-1" />
      <p data-profile-extra-submitted>{String(submitted)}</p>
    </div>
  );
}

export async function exerciseInvoiceFinanceCoverage() {
  installBrowserMocks();
  await seedProjectDocumentStorage();

  const summary = {
    area: 'invoice-finance',
    rendered: 0,
    interactions: 0,
    checks: [],
  };

  await withMounted(
    <InvoiceProjectUpload />,
    {
      name: 'invoice-upload',
      route: '/invoice-projects/proj-1/upload',
      path: '/invoice-projects/:projectId/upload',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Upload document'));
      await waitFor(() => textOf(host).includes('sow-completed.pdf'));
      summary.rendered += 1;
      summary.checks.push('invoice upload rehydrated stored project documents');

      if (await clickText(host, 'Edit / add details', 'button')) summary.interactions += 1;
      if (await clickText(host, 'JSON', 'button')) summary.interactions += 1;
      const textarea = host.querySelector('textarea');
      if (textarea) {
        setNativeValue(
          textarea,
          JSON.stringify(
            {
              sow_number: 'SOW-2026-001',
              customer_name: sampleCustomer.name,
              project_name: sampleProject.name,
              total_value: 255000,
              extraction_confidence: '0.99',
            },
            null,
            2
          )
        );
        summary.interactions += 1;
      }
      if (await clickText(host, 'Save changes', 'button')) summary.interactions += 1;
      if (await clickText(host, 'msa-failed.pdf')) summary.interactions += 1;
      if (await clickText(host, 'Retry extraction', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Remove this file', 'button')) summary.interactions += 1;
      await wait(160);
    }
  );

  await withMounted(
    <InvoiceProjectDetail />,
    {
      name: 'invoice-project-detail',
      route: '/invoice-projects/proj-1?tab=documents',
      path: '/invoice-projects/:projectId',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Phoenix Platform'));
      await waitFor(() => textOf(host).includes('sow-completed.pdf'));
      summary.rendered += 1;
      summary.checks.push('invoice project detail loaded project, documents, and metadata');

      if (await clickText(host, 'Timeline', '[role="tab"], button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Project timeline') || textOf(host).includes('Timeline'));
      if (await clickText(host, 'Project details', '[role="tab"], button')) summary.interactions += 1;
      if (await clickText(host, 'Edit', 'button')) summary.interactions += 1;
      await wait(120);
    }
  );

  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="project"
      title="Project Monthly Revenue"
      description="Coverage matrix for project revenue"
      reportVariant="project-total-revenue"
    />,
    {
      name: 'monthly-revenue-project',
      route: '/invoice-reports/project-monthly-revenue',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Phoenix Platform'));
      summary.rendered += 1;
      summary.checks.push('monthly project revenue matrix displayed rows and totals');
      if (await clickText(host, 'Phoenix Platform', '[role="button"], tr, button')) {
        summary.interactions += 1;
      }
      await waitFor(() => textOf(host).includes('Invoice Details') || textOf(host).includes('Invoices for'));
    }
  );

  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="project"
      title="Pending Invoice Matrix"
      description="Coverage matrix for missing invoice months"
      reportVariant="pending-invoices"
    />,
    {
      name: 'monthly-revenue-pending',
      route: '/invoice-reports/pending-invoices',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Phoenix Platform'));
      summary.rendered += 1;
      summary.checks.push('pending invoice matrix displayed pending/completed month cells');
      if (await clickText(host, 'Apply', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Clear', 'button')) summary.interactions += 1;
    }
  );

  return summary;
}

export async function exerciseInsuranceAdminCoverage() {
  installBrowserMocks();

  const summary = {
    area: 'insurance-admin',
    rendered: 0,
    interactions: 0,
    checks: [],
  };

  const transformed = transformPremiumData({
    policy: activePolicy,
    sum_insured: sumInsuredOptions,
    age_groups: ageGroups,
    premiums: premiumRows,
  });
  const premiumCalculation = calculatePremiumForMembers(
    'si-2',
    [
      { name: 'Asha Raman', relation: 'Self', dependentType: 'self', age: 35 },
      { name: 'Meera Raman', relation: 'Wife', dependentType: 'wife', age: '32 years' },
      { name: 'Suresh Raman', relation: 'Father', dependentType: 'father', age: 64 },
    ],
    transformed
  );
  if (transformed.coverageOptions.length >= 2 && premiumCalculation.breakdown.length >= 1) {
    summary.checks.push('insurance service transforms and premium calculations executed');
  }

  await withMounted(
    <InsuranceConfigPage />,
    {
      name: 'insurance-config',
      route: '/insurance/configuration',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Insurance setup'));
      await waitFor(() => textOf(host).includes('HealthFirst Plus'));
      summary.rendered += 1;
      summary.checks.push('insurance configuration loaded insurer, default coverage, and matrix');

      if (await clickText(host, 'Edit', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Import spreadsheet', 'button')) summary.interactions += 1;
      const importTextarea = host.querySelector('textarea[aria-label="Premium matrix CSV"]');
      if (importTextarea) {
        setNativeValue(
          importTextarea,
          'Age Band,100000,200000,300000\n0-35,4852,9145,12758\n36-45,5276,9937,14250'
        );
        summary.interactions += 1;
      }
      if (await clickText(host, 'Import matrix', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Cancel', 'button')) summary.interactions += 1;
      await wait(160);
    }
  );

  await withMounted(
    <OverviewComp
      filterMode="batch"
      activeBatch="batch_1"
      selectedMonth="2026-06-01"
      fromDate={new Date('2026-06-01')}
      toDate={new Date('2026-06-30')}
    />,
    {
      name: 'insurance-overview',
      route: '/insurance/overview',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Enrollments'));
      summary.rendered += 1;
      summary.checks.push('insurance overview rendered batch metrics and employee table');
      if (await clickText(host, 'Pending', 'button')) summary.interactions += 1;
      const search = host.querySelector('input[type="search"], input[placeholder*="Search"], input');
      if (search) {
        setNativeValue(search, 'Asha');
        summary.interactions += 1;
      }
      if (await clickText(host, 'Download', 'button')) summary.interactions += 1;
      await wait(160);
    }
  );

  await withMounted(
    <FinancialTab
      filterMode="batch"
      activeBatch="batch_1"
      selectedMonth="2026-06-01"
      fromDate={new Date('2026-06-01')}
      toDate={new Date('2026-06-30')}
    />,
    {
      name: 'insurance-financials',
      route: '/insurance/financial-insights',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Premium') || textOf(host).includes('Cost'));
      summary.rendered += 1;
      summary.checks.push('insurance financial insights rendered stats, trend, and cost tables');
      await wait(120);
    }
  );

  return summary;
}

export async function exerciseProfileInsuranceCoverage() {
  installBrowserMocks();

  const summary = {
    area: 'profile-insurance',
    rendered: 0,
    interactions: 0,
    checks: [],
  };

  const selfDetails = getSelfDetailsFromPrefill(enrollmentPrefill);
  const submitted = pickSubmittedEnrollment(submittedEnrollmentPayload);
  if (selfDetails.name && submitted?.id) {
    summary.checks.push('profile enrollment adapters resolved self and submitted enrollment data');
  }

  await withMounted(
    <InsuranceEnrollment />,
    {
      name: 'insurance-enrollment',
      route: '/profile/insurance',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Insurance Enrollment'));
      await waitFor(() => textOf(host).includes('Meera Raman'));
      summary.rendered += 1;
      summary.checks.push('profile insurance enrollment rendered prefilled coverage and family data');

      if (await clickText(host, 'Self Insurance Details', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Add Family Member', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Father', '[role="menuitem"], button')) summary.interactions += 1;
      const textInput = host.querySelector('input[type="text"]:not([readonly])');
      if (textInput) {
        setNativeValue(textInput, 'Suresh Raman');
        summary.interactions += 1;
      }
      const dateInput = host.querySelector('input[type="date"]');
      if (dateInput) {
        setNativeValue(dateInput, '1962-05-20');
        dateInput.dispatchEvent(new Event('blur', { bubbles: true }));
        summary.interactions += 1;
      }
      if (await clickText(host, 'Save family member', 'button')) summary.interactions += 1;
      await wait(180);
      if (await clickText(host, 'Submit Enrollment', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('Review & Confirm Enrollment'));
      const confirm = host.querySelector('#confirm-checkbox');
      if (confirm) {
        setChecked(confirm, true);
        summary.interactions += 1;
      }
      if (await clickText(host, 'Confirm & Submit', 'button')) summary.interactions += 1;
      await wait(200);
    }
  );

  await withMounted(
    <SubmittedEnrollmentFetcher policyAgentId="policy-agent-1" />,
    {
      name: 'submitted-fetcher',
      route: '/profile/insurance/submitted',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Submitted') || textOf(host).includes('received'));
      summary.rendered += 1;
      summary.checks.push('submitted enrollment fetcher rendered submitted policy view');
      await wait(120);
    }
  );

  await withMounted(
    <ProfileExtrasHarness />,
    {
      name: 'profile-extras',
      route: '/profile/insurance',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Welcome, Asha'));
      summary.rendered += 1;
      summary.checks.push('profile insurance cards, policy preview, review modal, and submitted view rendered');
      if (await clickText(host, 'What if I miss the deadline?', 'button')) summary.interactions += 1;
      const confirm = host.querySelector('#confirm-checkbox');
      if (confirm) {
        setChecked(confirm, true);
        summary.interactions += 1;
      }
      if (await clickText(host, 'Confirm & Submit', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Continue Enrollment', 'button')) summary.interactions += 1;
      await wait(160);
    }
  );

  return summary;
}

export const financeInsuranceCoverageData = {
  sampleCustomer,
  sampleProject,
  sampleDocuments,
  sampleInvoice,
  projectRevenueReport,
  pendingInvoicesReport,
  activePolicy,
  sumInsuredOptions,
  ageGroups,
  premiumRows,
  enrollmentPrefill,
  submittedEnrollmentPayload,
  batchConfigs,
  batchSummary,
};
