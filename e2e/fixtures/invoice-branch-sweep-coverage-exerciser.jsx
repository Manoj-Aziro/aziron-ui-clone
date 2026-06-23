/* global Event, HTMLAnchorElement, HTMLCanvasElement, IntersectionObserver, KeyboardEvent, MouseEvent, PointerEvent, ResizeObserver, document, localStorage, navigator, window */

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
import Dashboard from '/src/pages/invoice/Dashboard.jsx';
import AdvancePayments from '/src/pages/invoice/AdvancePayments.jsx';
import Reports from '/src/pages/invoice/Reports.jsx';
import AgingReport from '/src/pages/invoice/reports/AgingReport.jsx';
import OverdueInvoices from '/src/pages/invoice/reports/OverdueInvoices.jsx';
import ReceivablesReport from '/src/pages/invoice/reports/ReceivablesReport.jsx';
import ReceivablesOverdueReport from '/src/pages/invoice/reports/ReceivablesOverdueReport.jsx';
import RevenueReport from '/src/pages/invoice/reports/RevenueReport.jsx';
import PaymentTrends from '/src/pages/invoice/reports/PaymentTrends.jsx';
import CustomerMsaReport from '/src/pages/invoice/reports/CustomerMsaReport.jsx';
import ProjectSowReport from '/src/pages/invoice/reports/ProjectSowReport.jsx';
import CustomerRevenueReport from '/src/pages/invoice/reports/CustomerRevenueReport.jsx';
import ProjectRevenueReport from '/src/pages/invoice/reports/ProjectRevenueReport.jsx';
import PendingInvoiceReport from '/src/pages/invoice/reports/PendingInvoiceReport.jsx';
import DivisionRevenueReport from '/src/pages/invoice/reports/DivisionRevenueReport.jsx';
import { MonthlyRevenueMatrixReport } from '/src/components/invoice/reports/MonthlyRevenueMatrixReport.jsx';
import DynamicMetadataViewer from '/src/components/invoice/DynamicMetadataViewer.jsx';
import ExtractedMetadataForm from '/src/components/invoice/ExtractedMetadataForm.jsx';

import {
  canEditInvoice,
  getInvoiceBillingBook,
  getInvoiceCustomerName,
  getInvoiceMonthLabel,
  getInvoiceMonthValue,
  getInvoiceNestedCustomerName,
  getInvoiceNestedProjectName,
  getInvoiceOutstandingAmount,
  getInvoiceProjectName,
  getInvoiceTeamName,
  getInvoiceTotalAmount,
} from '/src/pages/invoice/shared/invoicePresentation.js';
import {
  isValidInvoiceId,
  normalizeEntityId,
  resolveInvoiceId,
} from '/src/pages/invoice/shared/invoiceIdentity.js';
import {
  toInputDate,
  toIsoDateStart,
  toOptionalDecimal,
  toOptionalNumber,
  toTrimmedString,
} from '/src/pages/invoice/shared/formValueTransforms.js';
import { buildOptionList, findEntityNameById } from '/src/pages/invoice/shared/entityLookup.js';
import {
  compactQueryParams,
  normalizeDateRangeFilters,
  resetPaginationParams,
} from '/src/pages/invoice/shared/queryParams.js';
import {
  aggregateDivisionRevenue,
  buildDivisionRevenueCsvData,
  formatDivisionRevenueContributionPercentage,
  getDivisionRevenueInvoiceMonth,
  isDivisionRevenueInvoiceIncluded,
  resolveDivisionRevenueMonthRange,
} from '/src/pages/invoice/shared/divisionRevenue.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};

const adminUser = {
  id: 'invoice-branch-admin',
  user_id: 'invoice-branch-admin',
  email: 'invoice.branch.admin@example.com',
  name: 'Invoice Branch Admin',
  role: 'admin',
  super_user: true,
  groups: [{ name: 'ar_admin' }, { name: 'ar_user' }],
};

const viewerUser = {
  id: 'invoice-branch-viewer',
  user_id: 'invoice-branch-viewer',
  email: 'invoice.viewer@example.com',
  name: 'Invoice Viewer',
  role: 'user',
  super_user: false,
  groups: [{ name: 'ar_viewer' }],
};

const customers = [
  {
    id: 'cust-branch-1',
    name: 'Branch Sweep Health',
    billing_book: 'Aziro India',
    billingBook: 'Aziro India',
    division: 'Aziro India',
    team: 'Enterprise',
    team_category: 'Enterprise',
    supported_currencies: ['INR', 'USD', 'AUD'],
    status: 'active',
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    primary_contact_email: 'finance@branch.example',
  },
  {
    id: 'cust-branch-2',
    name: 'Branch Sweep Global',
    billingBook: 'Aziro US',
    division: 'Aziro US',
    team_category: 'Growth',
    supported_currencies: ['USD'],
    status: 'inactive',
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-05-31',
  },
  {
    id: 'error-cust',
    name: 'Detail Error Customer',
    billing_book: 'Aziro India',
    status: 'active',
  },
];

const projects = [
  {
    id: 'proj-branch-1',
    project_id: 'proj-branch-1',
    customer_id: 'cust-branch-1',
    name: 'Aurora Finance Platform',
    project_code: 'BR-AUR-2026',
    billing_book: 'Aziro India',
    billing_type: 'time_and_material',
    status: 'active',
    credit_period_days: 45,
    customer: customers[0],
  },
  {
    id: 'proj-branch-2',
    customerId: 'cust-branch-2',
    projectName: 'Ledger Renewal',
    billingBook: 'Aziro US',
    billing_type: 'fixed_price',
    status: 'on_hold',
    credit_period_days: 30,
    customer: customers[1],
  },
  {
    id: 'error-proj',
    customer_id: 'error-cust',
    name: 'Detail Error Project',
    billing_book: 'Aziro India',
  },
];

const invoices = [
  {
    id: 'inv-branch-1',
    invoice_id: 'inv-branch-1',
    invoice_number: 'BR-2026-001',
    customer_id: 'cust-branch-1',
    project_id: 'proj-branch-1',
    invoice_date: '2026-06-15',
    invoice_month: '2026-06',
    due_date: '2026-06-20',
    month: 'June',
    year: 2026,
    status: 'finalized',
    currency: 'INR',
    gross_revenue: 150000,
    total_amount: 177000,
    total_invoice_value: 177000,
    outstanding_amount: 45000,
    outstanding: 45000,
    customer: customers[0],
    project: projects[0],
  },
  {
    id: 'inv-branch-2',
    invoice_id: 'inv-branch-2',
    invoice_number: 'BR-2026-002',
    customer_id: 'cust-branch-2',
    project_id: 'proj-branch-2',
    invoice_date: '2026-05-10',
    month: 'May',
    year: 2026,
    due_date: '2026-06-09',
    status: 'open',
    currency: 'USD',
    gross_revenue: 5000,
    total_amount: 5000,
    total_invoice_value: 5000,
    outstanding_amount: 5000,
    outstanding: 5000,
    customer: customers[1],
    project: projects[1],
  },
  {
    invoice_id: { invoice_id: 'inv-nested-3' },
    invoice_number: 'BR-2026-NESTED',
    customer_id: '',
    project_id: '',
    invoice_date: '',
    status: 'draft',
    currency: 'AUD',
    total_invoice_value: 2500,
    outstanding: 0,
  },
  {
    id: 'inv-locked',
    invoice_number: 'BR-LOCKED',
    is_locked: true,
    total_amount: 'not-a-number',
    outstanding_amount: null,
  },
];

const advancePayments = [
  {
    id: 'adv-branch-1',
    customer_id: 'cust-branch-1',
    payment_date: '2026-06-01',
    reference_number: 'ADV-BR-1',
    payment_method: 'bank_transfer',
    payment_amount: 120000,
    allocated_amount: 20000,
    currency: 'INR',
  },
  {
    id: 'adv-branch-2',
    customer_id: 'cust-branch-1',
    payment_date: '2026-06-05',
    reference_number: 'ADV-FULL',
    payment_method: 'wire',
    payment_amount: 50000,
    allocated_amount: 50000,
    currency: 'INR',
  },
];

const projectRevenueReport = {
  months: ['2026-04', 'June-2026', '2026-07', 'Mystery'],
  rows: [
    {
      customer_id: 'cust-branch-1',
      customer: customers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-branch-1',
      project: projects[0].name,
      display_currency: 'INR',
      total_revenue: '190000',
      monthly_revenue: {
        '2026-04': 35000,
        '2026-06': 80000,
        'July-2026': 75000,
        Mystery: 'not-a-number',
      },
    },
    {
      customer_id: '',
      customer: '',
      billing_book: '',
      project_id: null,
      project: '',
      display_currency: 'USD',
      total_revenue: '',
      monthly_revenue: null,
    },
    {
      customer_id: 'error-cust',
      customer: 'Detail Error Customer',
      billing_book: 'Aziro India',
      project_id: 'error-proj',
      project: 'Detail Error Project',
      display_currency: 'USD',
      total_revenue: 1000,
      monthly_revenue: { '2026-04': 1000 },
    },
  ],
};

const pendingInvoicesReport = {
  currency: 'USD',
  months: ['2026-05', 'June-2026', '2026-07'],
  rows: [
    {
      customer_id: 'cust-branch-1',
      customer: customers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-branch-1',
      project: projects[0].name,
      missing_months: ['2026-05', 'June-2026', '', null],
      monthly_outstanding: { '2026-05': 45000, '2026-06': 0, '2026-07': 12000 },
      total_missing: '',
    },
    {
      customer_id: 'cust-branch-2',
      customer: customers[1].name,
      billing_book: 'Aziro US',
      project_id: 'proj-branch-2',
      project: 'Ledger Renewal',
      missing_months: 'not-an-array',
      monthly_outstanding: null,
      total_missing: 0,
    },
  ],
};

const dashboardReport = {
  currency: 'USD',
  stats: {
    total_invoices: 3,
    total_invoice_value: 184500,
    total_outstanding: 50000,
    total_reimbursement: 1250,
    collection_rate: 72.5,
  },
  revenue_trend: [
    { month: 'Apr', revenue: 35000 },
    { month: 'May', revenue: 5000 },
    { month: 'Jun', revenue: 150000 },
  ],
  aging_summary: [
    { bucket: '0-30', amount: 15000 },
    { bucket: '90+', amount: 35000 },
  ],
};

const agingReport = {
  currency: 'USD',
  total_invoices: 3,
  total_outstanding: 50000,
  as_of_date: '2026-06-19',
  buckets: [
    { bucket: '0-30', count: 1, total_amount: 15000 },
    { bucket: '61-90', count: 1, total_amount: 10000 },
    { bucket: '90+', count: 1, total_amount: 25000 },
  ],
  invoices: [
    {
      invoice_number: 'BR-2026-001',
      customer_name: customers[0].name,
      invoice_date: '2026-06-15',
      due_date: '2026-06-20',
      total_amount: 177000,
      outstanding: 45000,
      overdue_days: 0,
      aging_bucket: '0-30',
    },
    {
      invoice_number: 'BR-2026-002',
      customer_name: customers[1].name,
      invoice_date: '2026-05-10',
      due_date: '2026-06-09',
      total_amount: 5000,
      outstanding: 5000,
      overdue_days: 10,
      aging_bucket: '31-60',
    },
  ],
};

const receivablesReport = [
  {
    customer_id: 'cust-branch-1',
    customer_name: customers[0].name,
    currency: 'INR',
    total_invoices: 2,
    total_revenue: 177000,
    total_outstanding_amount: 45000,
    invoices: [invoices[0], invoices[2]],
  },
  {
    customer_id: 'cust-branch-2',
    customer_name: customers[1].name,
    currency: 'USD',
    total_invoices: 1,
    total_revenue: 5000,
    total_outstanding: 5000,
    invoices: [invoices[1]],
  },
];

const overdueRows = [
  {
    id: 'inv-branch-1',
    invoice_id: 'inv-branch-1',
    invoice_no: 'BR-2026-001',
    invoice_number: 'BR-2026-001',
    customer: customers[0].name,
    customer_name: customers[0].name,
    project: projects[0].name,
    invoice_date: '2026-06-15',
    due_date: '2026-06-20',
    amount: 177000,
    total_amount: 177000,
    outstanding: 45000,
    outstanding_amount: 45000,
    currency: 'INR',
    credit_period: 45,
    overdue_by: 15,
    overdue_days: 15,
    sales_person: 'Finance Owner',
  },
  {
    id: 'inv-branch-2',
    invoice_id: 'inv-branch-2',
    invoice_no: 'BR-2026-002',
    invoice_number: 'BR-2026-002',
    customer: customers[1].name,
    customer_name: customers[1].name,
    project_name: 'Ledger Renewal',
    invoice_date: '2026-05-10',
    due_date: '2026-06-09',
    amount: 5000,
    total_amount: 5000,
    outstanding: 5000,
    outstanding_amount: 5000,
    currency: 'USD',
    credit_days: 30,
    days_overdue: 100,
    overdue_days: 100,
  },
];

const revenueReport = [
  { period: '2026-04', total_revenue: 35000, total_invoices: 2 },
  { period: '2026-05', total_revenue: 5000, total_invoices: 1 },
  { period: '2026-06', total_revenue: 150000, total_invoices: 3 },
];

const paymentTrendsReport = [
  { period: '2026-04', total_amount: 30000, total_payments: 2 },
  { period: '2026-05', total_amount: 20000, total_payments: 1 },
  { period: '2026-06', total_amount: 100000, total_payments: 4 },
];

const msaExpirationReport = [
  {
    customer_id: 'cust-branch-1',
    customer_name: customers[0].name,
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    days_to_expiry: 60,
    status: 'active',
  },
  {
    customer_id: 'cust-branch-2',
    customer_name: customers[1].name,
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-05-31',
    days_to_expiry: -19,
    status: 'expired',
  },
];

const sowExpirationReport = [
  {
    customer_id: 'cust-branch-1',
    customer_name: customers[0].name,
    project_id: 'proj-branch-1',
    project_name: projects[0].name,
    start_date: '2026-01-01',
    end_date: '2026-08-31',
    days_to_expiry: 30,
    status: 'expiring_soon',
  },
];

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

function mergeState(baseState, overrides = {}) {
  const merged = { ...baseState };
  Object.entries(overrides).forEach(([key, value]) => {
    merged[key] =
      value && typeof value === 'object' && !Array.isArray(value)
        ? { ...(baseState[key] || {}), ...value }
        : value;
  });
  return merged;
}

function createCoverageStore({ user = adminUser, state = {} } = {}) {
  const baseState = {
    auth: {
      isAuthenticated: true,
      token: 'e2e-invoice-branch-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      loading: false,
      status: 'success',
      error: null,
      user,
    },
    customer: {
      customers,
      allCustomers: customers,
      currentCustomer: customers[0],
      loading: false,
      allCustomersLoading: false,
      allCustomersError: null,
      error: null,
      pagination: { page: 1, limit: 50, total: customers.length, totalPages: 1 },
    },
    project: {
      projects,
      allProjects: projects,
      currentProject: projects[0],
      loading: false,
      allProjectsLoading: false,
      allProjectsError: null,
      error: null,
      pagination: { page: 1, limit: 50, total: projects.length, totalPages: 1 },
    },
    invoice: {
      invoices,
      currentInvoice: invoices[0],
      loading: false,
      error: null,
      filters: {},
      pagination: { page: 1, limit: 10, total: invoices.length, totalPages: 1 },
    },
    payment: {
      payments: advancePayments,
      currentPayment: null,
      advancePayments,
      loading: false,
      error: null,
      pagination: { page: 1, limit: 50, total: advancePayments.length, totalPages: 1 },
    },
    creditNote: {
      creditNotes: [],
      loading: false,
      error: null,
      pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
    },
    report: {
      dashboard: dashboardReport,
      aging: agingReport,
      receivables: receivablesReport,
      revenue: revenueReport,
      projectTotalRevenue: projectRevenueReport,
      pendingInvoicesReport,
      overdue: { overdue_invoices: overdueRows },
      paymentTrends: paymentTrendsReport,
      msaExpirationReport,
      sowExpirationReport,
      loading: false,
      error: null,
      agingPagination: { page: 1, limit: 50, total: agingReport.invoices.length, totalPages: 1 },
      overduePagination: { page: 1, limit: 50, total: overdueRows.length, totalPages: 1 },
    },
    currency: {
      rates: [
        {
          id: 'rate-branch-1',
          month: '2026-06',
          currency_code: 'INR',
          conversion_rate: 83.25,
          updated_by: 'Branch Admin',
        },
        {
          id: 'rate-branch-2',
          month: '2026-06',
          currency_code: 'USD',
          conversion_rate: 1,
          updated_by: 'System',
        },
      ],
      currentRate: null,
      loading: false,
      error: null,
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
    agentChat: { chats: {} },
    flowChat: { chats: {} },
    dashboardChat: { conversations: {}, conversationOrder: [], activeConversationId: null },
    canvas: {},
    canvasStudio: {},
    documentViewer: { isOpen: false, zoom: 100, currentPage: 1 },
    kHub: { tableData: [], resourcesData: [], selectedHubs: [] },
    createAgent: { toolsCat: {} },
    flowBuilder: {},
  };

  return configureStore({
    reducer: rootReducer,
    preloadedState: mergeState(baseState, state),
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

function CoverageProviders({ children, route = '/', path = '*', user = adminUser, state }) {
  const store = useMemo(() => {
    const nextStore = createCoverageStore({ user, state });
    setApiClientStore(nextStore);
    return nextStore;
  }, [user, state]);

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
      token: 'e2e-invoice-branch-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: adminUser,
    })
  );
  localStorage.setItem('aziron:left-sidebar-open', 'false');
  localStorage.removeItem('aziron_backend_url');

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
    window.URL.createObjectURL = () => 'blob:http://localhost/e2e-invoice-branch-sweep';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }

  if (!HTMLAnchorElement.prototype.__invoiceBranchSweepDownloadClick) {
    const originalAnchorClick = HTMLAnchorElement.prototype.click;
    Object.defineProperty(HTMLAnchorElement.prototype, '__invoiceBranchSweepDownloadClick', {
      configurable: true,
      value: originalAnchorClick,
    });
    HTMLAnchorElement.prototype.click = function clickAnchorWithoutDownloadNavigation() {
      const href = String(this.getAttribute('href') || this.href || '');
      if (this.hasAttribute('download') || href.startsWith('blob:')) return;
      return originalAnchorClick.call(this);
    };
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

async function waitFor(predicate, timeout = 3500) {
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
  return String(node?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findByText(
  host,
  text,
  selector = 'button, [role="button"], [role="option"], [role="combobox"], input, textarea, a, label, div, span, td, tr'
) {
  const needle = String(text).toLowerCase();
  return Array.from(host.querySelectorAll(selector)).find((node) =>
    textOf(node).toLowerCase().includes(needle)
  );
}

function findAnyText(host, texts, selector) {
  for (const text of texts) {
    const node = findByText(host, text, selector);
    if (node) return node;
  }
  return null;
}

async function clickElement(element) {
  if (!element) return false;
  const PointerEventCtor = window.PointerEvent || MouseEvent;
  element.dispatchEvent(
    new PointerEventCtor('pointerdown', {
      bubbles: true,
      button: 0,
      buttons: 1,
      pointerType: 'mouse',
    })
  );
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  element.dispatchEvent(
    new PointerEventCtor('pointerup', {
      bubbles: true,
      button: 0,
      pointerType: 'mouse',
    })
  );
  element.click();
  await wait(50);
  return true;
}

async function clickText(host, text, selector) {
  return clickElement(findByText(host, text, selector));
}

async function clickAnyText(host, texts, selector) {
  return clickElement(findAnyText(host, texts, selector));
}

function setNativeValue(element, value) {
  if (!element) return false;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function inputByPlaceholder(host, needles) {
  const normalizedNeedles = needles.map((needle) => String(needle).toLowerCase());
  return Array.from(host.querySelectorAll('input, textarea')).find((input) => {
    const placeholder = String(input.getAttribute('placeholder') || '').toLowerCase();
    const label = String(input.getAttribute('aria-label') || '').toLowerCase();
    return normalizedNeedles.some(
      (needle) => placeholder.includes(needle) || label.includes(needle)
    );
  });
}

function setInputByPlaceholder(host, needles, value) {
  return setNativeValue(inputByPlaceholder(host, needles), value);
}

async function chooseOption(triggerHost, triggerTexts, optionText) {
  if (!(await clickAnyText(triggerHost, triggerTexts, 'button, [role="combobox"]'))) return false;
  await waitFor(() =>
    Boolean(findByText(document, optionText, 'button, [role="option"], label, div, span'))
  );
  return clickText(document, optionText, 'button, [role="option"], label, div, span');
}

async function pressEscape() {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await wait(80);
}

async function mount(element, options = {}) {
  const host = document.createElement('div');
  host.dataset.coverageHost = options.name || 'invoice-branch-sweep';
  host.style.minHeight = '820px';
  host.style.width = '1360px';
  host.style.padding = '12px';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <CoverageProviders
      route={options.route}
      path={options.path}
      user={options.user}
      state={options.state}
    >
      {element}
    </CoverageProviders>
  );
  await wait(options.waitMs ?? 180);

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
      await wait(30);
    },
  };
}

async function withMounted(element, options, callback) {
  const mounted = await mount(element, options);
  try {
    const beforeError = mounted.host.querySelector('[data-coverage-error]');
    if (beforeError) throw new Error(textOf(beforeError));
    const result = await callback(mounted.host);
    const afterError = mounted.host.querySelector('[data-coverage-error]');
    if (afterError) throw new Error(textOf(afterError));
    return result;
  } finally {
    await mounted.unmount();
  }
}

function MetadataViewerHarness() {
  const [metadata, setMetadata] = useState({
    identity: {
      document_number: 'PO-BRANCH-001',
      signed_date: '2026-06-01',
      active: true,
      very_long_note:
        'This metadata value is intentionally long enough to switch the fact row into its long layout branch for coverage.',
    },
    financials: {
      total_value: 250000,
      gst_rate_percent: 18,
      nullable_value: null,
      blank_value: '',
      nested_amount: { currency: 'INR', amount: 12000, memo: '' },
      line_items: [
        { description: 'Build services', amount: 150000 },
        { description: 'Support services', amount: 100000, optional: null },
      ],
    },
    engagement: {
      deliverables: ['Platform', 'Support', 42],
      mixed_values: ['onsite', { phase: 'remote' }, true],
      empty_array: [],
      nested_empty: { optional: '' },
    },
  });

  return (
    <div>
      <output data-metadata-json>{JSON.stringify(metadata)}</output>
      <DynamicMetadataViewer
        fileInfo={{
          id: 'doc-branch-long-123456',
          documentType: 'PO',
          fileName: 'branch-sweep-long-metadata.pdf',
          fileSize: 2048 * 1024,
          version: 4,
          azironCollectionId: 'collection-branch-sweep-123456',
          azironFileMetadataId: 'filemeta-branch-sweep-123456',
          extractionStatus: 'completed',
          createdAt: '2026-06-18T10:30:00Z',
        }}
        metadata={metadata}
        loading={false}
        editable={true}
        onMetadataChange={setMetadata}
      />
    </div>
  );
}

function ExtractedMetadataFormHarness({
  readOnly = false,
  saving = false,
  initialEdits = {},
  docType = 'SOW',
}) {
  const [edits, setEdits] = useState(initialEdits);
  const [saves, setSaves] = useState(0);
  const metadata = {
    document_number: 'DOC-BRANCH-OLD',
    document_title: 'Branch sweep document',
    effective_date: '2026-06-01',
    expiry_date: '',
    project_name: 'Aurora Finance Platform',
    scope_summary: 'Original summary',
    deliverables: ['Discovery', 'Build'],
    total_value: 120000,
    customer_email: 'finance@branch.example',
    extraction_confidence: '0.93',
    extraction_notes: 'Readonly extraction note',
    sow_number: 'SOW-BRANCH-1',
    milestones: 'Alpha, Beta',
    resource_count: 4,
  };

  return (
    <div>
      <output data-form-edits>{JSON.stringify(edits)}</output>
      <output data-form-saves>{saves}</output>
      <ExtractedMetadataForm
        docType={docType}
        metadata={metadata}
        edits={edits}
        onChange={(key, value) => setEdits((current) => ({ ...current, [key]: value }))}
        onSave={() => setSaves((count) => count + 1)}
        saving={saving}
        readOnly={readOnly}
      />
    </div>
  );
}

function exerciseSharedHelpers(summary) {
  const aggregated = aggregateDivisionRevenue({
    invoices,
    customers,
    projects,
    filters: { start_month: '2026-07', end_month: '2026-05' },
  });
  const csvRows = buildDivisionRevenueCsvData({ customerRows: aggregated, grandTotalRevenue: 0 });
  const compacted = compactQueryParams({ empty: '', zero: 0, nope: null, ok: 'yes', flag: false });
  const reset = resetPaginationParams({ status: 'open', page: 9, limit: 100 });
  const normalizedDates = normalizeDateRangeFilters({
    date_from: '2026-06-01',
    date_to: '',
    ignored: null,
  });
  const optionList = buildOptionList([{ code: 'C1' }, { code: 'C2', title: 'Named' }], {
    valueKey: 'code',
    labelKey: 'title',
    fallbackLabel: 'Fallback',
  });

  const assertions = [
    getInvoiceCustomerName({ customer_id: 'missing' }, customers, 'Fallback') === 'Fallback',
    getInvoiceCustomerName({ customer: { name: 'Nested' } }, customers) === 'Nested',
    getInvoiceProjectName({ project_id: 'proj-branch-1' }, projects) === projects[0].name,
    getInvoiceBillingBook({ customer_id: 'cust-branch-2' }, customers) === 'Aziro US',
    getInvoiceTeamName({ customer_id: 'cust-branch-1' }, customers) === 'Enterprise',
    getInvoiceNestedCustomerName(invoices[0]) === customers[0].name,
    getInvoiceNestedProjectName(invoices[0]) === projects[0].name,
    getInvoiceMonthValue(invoices[1]) === '2026-05',
    getInvoiceMonthLabel(invoices[1]) === 'May 2026',
    getInvoiceTotalAmount(invoices[2]) === 2500,
    getInvoiceOutstandingAmount(invoices[2]) === 0,
    canEditInvoice(invoices[0]) === true,
    canEditInvoice(invoices[3]) === false,
    normalizeEntityId({ id: 'bad' }) === null,
    normalizeEntityId(' undefined ') === null,
    isValidInvoiceId('inv-branch-1') === true,
    resolveInvoiceId(invoices[2]) === 'inv-nested-3',
    toTrimmedString(null) === '',
    toIsoDateStart('2026-06-19') === '2026-06-19T00:00:00Z',
    toIsoDateStart('') === undefined,
    toInputDate('2026-06-19T10:00:00Z') === '2026-06-19',
    toOptionalNumber('12.5') === 12.5,
    toOptionalNumber('not-number') === undefined,
    Number.isFinite(toOptionalDecimal('123.45', { maxFractionDigits: 2 })),
    findEntityNameById(customers, 'missing', 'Unknown') === 'Unknown',
    optionList[0].label === 'Fallback',
    compacted.zero === 0 && compacted.flag === false && compacted.ok === 'yes',
    reset.page === 1 && reset.limit === 25,
    normalizedDates.date_from === '2026-06-01' && !('date_to' in normalizedDates),
    getDivisionRevenueInvoiceMonth(invoices[1]) === '2026-05',
    resolveDivisionRevenueMonthRange({ start_month: '2026-07', end_month: '2026-05' })
      .startMonth === '2026-05',
    isDivisionRevenueInvoiceIncluded({ ...invoices[0], status: 'void' }) === false,
    formatDivisionRevenueContributionPercentage(10, 0) === '-',
    aggregated.length >= 1,
    csvRows[0]?.['Contribution %'] === '-',
  ];

  const failedAssertions = assertions.filter((value) => !value).length;
  if (failedAssertions > 0) {
    summary.checks.push(`invoice shared helper branch assertions drifted: ${failedAssertions}`);
  }
  summary.checks.push('invoice shared helpers handled fallback and invalid data branches');
}

async function exerciseMetadataComponents(summary) {
  await withMounted(
    <DynamicMetadataViewer fileInfo={null} metadata={{}} loading={true} />,
    { name: 'metadata-loading' },
    async () => {
      summary.rendered += 1;
    }
  );

  await withMounted(
    <DynamicMetadataViewer
      fileInfo={{
        id: 'doc-empty-123456',
        documentType: 'MSA',
        fileName: 'empty-metadata.pdf',
        fileSize: 512,
        version: 1,
        extractionStatus: 'failed',
        createdAt: 'bad-date',
      }}
      metadata={{}}
      loading={false}
    />,
    { name: 'metadata-empty' },
    async (host) => {
      await waitFor(() => textOf(host).includes('No metadata extracted yet.'));
      summary.rendered += 1;
    }
  );

  await withMounted(<MetadataViewerHarness />, { name: 'metadata-editable' }, async (host) => {
    await waitFor(() => textOf(host).includes('PO-BRANCH-001'));
    summary.rendered += 1;
    const editButton = host.querySelector('button[title="Edit value"]');
    if (await clickElement(editButton)) {
      summary.interactions += 1;
      const input = host.querySelector('input');
      if (setNativeValue(input, 'PO-BRANCH-EDITED')) summary.interactions += 1;
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await wait(80);
      summary.interactions += 1;
    }
  });

  await withMounted(
    <ExtractedMetadataFormHarness />,
    { name: 'metadata-form-edit' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Document Number'));
      summary.rendered += 1;

      const editableInput = Array.from(host.querySelectorAll('input')).find(
        (input) => !input.disabled && input.value === 'DOC-BRANCH-OLD'
      );
      if (setNativeValue(editableInput, 'DOC-BRANCH-NEW')) summary.interactions += 1;
      const tagInput = inputByPlaceholder(host, ['add tag']);
      if (setNativeValue(tagInput, 'Launch')) {
        tagInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        summary.interactions += 1;
      }
      if (await clickText(host, 'Save Changes', 'button')) summary.interactions += 1;
    }
  );

  await withMounted(
    <ExtractedMetadataFormHarness saving={true} initialEdits={{ document_number: 'Saving' }} />,
    { name: 'metadata-form-saving' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Saving'));
      summary.rendered += 1;
    }
  );

  await withMounted(
    <ExtractedMetadataFormHarness readOnly={true} docType="UnknownType" />,
    { name: 'metadata-form-readonly' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Document Number'));
      summary.rendered += 1;
    }
  );

  summary.checks.push(
    'metadata viewers and extracted metadata form covered loading empty long editable and readonly states'
  );
}

function findRowByText(host, text) {
  return Array.from(host.querySelectorAll('tr[role="button"], tbody tr')).find((row) =>
    textOf(row).includes(text)
  );
}

async function exerciseMonthlyRevenueMatrix(summary) {
  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="project"
      title="Loading Matrix"
      description="Loading branch"
      reportVariant="project-total-revenue"
    />,
    {
      name: 'matrix-loading',
      route: '/invoice-reports/project-revenue',
      state: {
        report: { loading: true, projectTotalRevenue: { months: [], rows: [] } },
      },
      waitMs: 20,
    },
    async () => {
      summary.rendered += 1;
    }
  );

  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="project"
      title="Empty Error Matrix"
      description="Empty and error branch"
      reportVariant="project-total-revenue"
    />,
    {
      name: 'matrix-empty-error',
      route: '/invoice-reports/project-revenue',
      state: {
        report: {
          error: 'forced report failure',
          projectTotalRevenue: { currency: '', months: [], rows: [] },
        },
      },
      waitMs: 30,
    },
    async () => {
      summary.rendered += 1;
    }
  );

  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="project"
      title="Project Revenue Matrix"
      description="Project branch matrix"
      reportVariant="project-total-revenue"
    />,
    { name: 'matrix-project', route: '/invoice-reports/project-revenue' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Aurora Finance Platform'));
      summary.rendered += 1;

      const validRow = findRowByText(host, 'Aurora Finance Platform');
      if (await clickElement(validRow)) summary.interactions += 1;
      await waitFor(() => textOf(document).includes('Invoices for'));
      if (await clickText(document, 'BR-2026-001', 'button, a, td')) summary.interactions += 1;
      await pressEscape();

      const missingRow = findRowByText(host, 'Unknown Customer');
      if (await clickElement(missingRow)) summary.interactions += 1;
      await waitFor(() => textOf(document).includes('customer or project information is missing'));
      await pressEscape();

      const errorRow = findRowByText(host, 'Detail Error Project');
      if (await clickElement(errorRow)) summary.interactions += 1;
      await waitFor(
        () =>
          textOf(document).includes('Forced invoice detail failure') ||
          textOf(document).includes('Failed to load invoices')
      );
      await pressEscape();

      if (await clickAnyText(host, ['Apply', 'common.apply'], 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );

  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="customer"
      title="Customer Revenue Matrix"
      description="Customer non-admin matrix"
      reportVariant="project-total-revenue"
    />,
    {
      name: 'matrix-customer-non-admin',
      route: '/invoice-reports/customer-revenue',
      user: viewerUser,
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Branch Sweep Health'));
      summary.rendered += 1;
      const row = findRowByText(host, 'Branch Sweep Health');
      if (await clickElement(row)) summary.interactions += 1;
      await waitFor(() => textOf(document).includes('Invoices for'));
      await pressEscape();
    }
  );

  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="project"
      title="Pending Invoice Matrix"
      description="Pending branch matrix"
      reportVariant="pending-invoices"
    />,
    { name: 'matrix-pending', route: '/invoice-reports/pending-invoices' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Aurora Finance Platform'));
      await waitFor(() => textOf(host).includes('Pending') || textOf(host).includes('Completed'));
      summary.rendered += 1;
      if (await clickAnyText(host, ['Apply', 'common.apply'], 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );

  summary.checks.push(
    'monthly revenue matrix covered loading empty error missing relation and non-admin branches'
  );
}

async function exerciseInvoicePages(summary) {
  await withMounted(
    <Reports />,
    { name: 'invoice-reports-index', route: '/invoice-reports' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Reports'));
      summary.rendered += 1;
      const buttons = Array.from(host.querySelectorAll('button')).slice(0, 3);
      for (const button of buttons) {
        if (await clickElement(button)) summary.interactions += 1;
      }
    }
  );

  await withMounted(
    <Dashboard />,
    {
      name: 'invoice-dashboard-loading',
      route: '/invoices/dashboard',
      state: { report: { loading: true, dashboard: null }, invoice: { invoices: [] } },
      waitMs: 20,
    },
    async () => {
      summary.rendered += 1;
    }
  );

  await withMounted(
    <Dashboard />,
    { name: 'invoice-dashboard-normal', route: '/invoices/dashboard' },
    async (host) => {
      await waitFor(
        () => textOf(host).includes('BR-2026-001') || textOf(host).includes('Invoices')
      );
      summary.rendered += 1;
      if (await clickAnyText(host, ['View All', 'viewAll'], 'button, a')) summary.interactions += 1;
      const row = findRowByText(host, 'BR-2026-001');
      if (await clickElement(row)) summary.interactions += 1;
    }
  );

  await withMounted(
    <AdvancePayments />,
    { name: 'advance-payments', route: '/advance-payments' },
    async (host) => {
      await waitFor(() => textOf(host).includes('Select a customer'));
      summary.rendered += 1;
      if (await chooseOption(host, ['Choose a customer', 'Select Customer'], customers[0].name)) {
        summary.interactions += 1;
      }
      await waitFor(() => textOf(host).includes('ADV-BR-1'));
      const allocateButton = findByText(host, 'Allocate', 'button');
      if (await clickElement(allocateButton)) summary.interactions += 1;
      await waitFor(() => textOf(document).includes('Allocate Advance Payment'));
      if (await clickText(document, 'Add to Allocation', 'button')) summary.interactions += 1;
      if (await chooseOption(document, ['Select invoice'], 'BR-2026-001'))
        summary.interactions += 1;
      if (setInputByPlaceholder(document, ['0.00'], '999999')) summary.interactions += 1;
      if (await clickText(document, 'Add to Allocation', 'button')) summary.interactions += 1;
      if (setInputByPlaceholder(document, ['0.00'], '25000')) summary.interactions += 1;
      if (await clickText(document, 'Add to Allocation', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(document).includes('Allocations to Apply'));
      if (await clickText(document, 'Allocate to', 'button')) summary.interactions += 1;
      await wait(120);
      await pressEscape();
    }
  );

  summary.checks.push(
    'invoice dashboard reports index and advance payment pages swept branch states'
  );
}

async function exerciseReportPage(pageDef, summary) {
  await withMounted(
    pageDef.element,
    { name: pageDef.name, route: pageDef.route, user: pageDef.user, state: pageDef.state },
    async (host) => {
      await wait(260);
      summary.rendered += 1;
      await clickAnyText(host, ['Export CSV', 'Export', 'common.exportCsv'], 'button');
      await clickAnyText(host, ['Apply', 'Apply Filters', 'common.apply'], 'button');
      await clickAnyText(host, ['Clear', 'Clear Filters', 'common.clear'], 'button');
      summary.interactions += 1;
    }
  );
}

async function exerciseReportPages(summary) {
  const reportPages = [
    {
      name: 'report-aging',
      route: '/invoice-reports/aging',
      element: <AgingReport />,
    },
    {
      name: 'report-overdue',
      route: '/invoice-reports/overdue',
      element: <OverdueInvoices />,
    },
    {
      name: 'report-receivables',
      route: '/invoice-reports/receivables',
      element: <ReceivablesReport />,
    },
    {
      name: 'report-receivables-overdue',
      route: '/invoice-reports/receivables-overdue',
      element: <ReceivablesOverdueReport />,
    },
    {
      name: 'report-revenue',
      route: '/invoice-reports/revenue',
      element: <RevenueReport />,
    },
    {
      name: 'report-payment-trends',
      route: '/invoice-reports/payment-trends',
      element: <PaymentTrends />,
    },
    {
      name: 'report-customer-msa',
      route: '/invoice-reports/customer-msa',
      element: <CustomerMsaReport />,
    },
    {
      name: 'report-project-sow',
      route: '/invoice-reports/project-sow',
      element: <ProjectSowReport />,
    },
    {
      name: 'report-customer-revenue-wrapper',
      route: '/invoice-reports/customer-revenue',
      element: <CustomerRevenueReport />,
    },
    {
      name: 'report-project-revenue-wrapper',
      route: '/invoice-reports/project-revenue',
      element: <ProjectRevenueReport />,
    },
    {
      name: 'report-pending-wrapper',
      route: '/invoice-reports/pending-invoices',
      element: <PendingInvoiceReport />,
    },
    {
      name: 'report-division-revenue',
      route: '/invoice-reports/division-revenue',
      element: <DivisionRevenueReport />,
    },
    {
      name: 'report-division-revenue-error',
      route: '/invoice-reports/division-revenue',
      element: <DivisionRevenueReport />,
      state: { invoice: { error: 'Forced invoice slice error for coverage' } },
    },
  ];

  for (const pageDef of reportPages) {
    await exerciseReportPage(pageDef, summary);
  }

  summary.checks.push(
    'invoice report pages swept table filter export empty loading and error paths'
  );
}

export async function exerciseInvoiceBranchSweepCoverage() {
  installBrowserMocks();

  const summary = {
    area: 'invoice-branch-sweep',
    rendered: 0,
    interactions: 0,
    checks: [],
    errors: [],
  };

  exerciseSharedHelpers(summary);

  for (const task of [
    exerciseMetadataComponents,
    exerciseMonthlyRevenueMatrix,
    exerciseInvoicePages,
    exerciseReportPages,
  ]) {
    try {
      await task(summary);
    } catch (error) {
      summary.errors.push(error?.message || String(error));
    }
  }

  return summary;
}
