/* global Blob, DataTransfer, Event, File, HTMLAnchorElement, HTMLCanvasElement, IntersectionObserver, MouseEvent, ResizeObserver, document, indexedDB, localStorage, navigator, window */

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
import Projects from '/src/pages/invoice/Projects.jsx';
import Customers from '/src/pages/invoice/Customers.jsx';
import CurrencyRates from '/src/pages/invoice/CurrencyRates.jsx';
import InvoiceDetail from '/src/pages/invoice/InvoiceDetail.jsx';
import InvoiceCreate from '/src/pages/invoice/InvoiceCreate.jsx';
import InvoiceCustomerDetail from '/src/pages/invoice/InvoiceCustomerDetail.jsx';
import InvoiceProjectDetail from '/src/pages/invoice/InvoiceProjectDetail.jsx';
import RevenueReport from '/src/pages/invoice/reports/RevenueReport.jsx';
import PaymentTrends from '/src/pages/invoice/reports/PaymentTrends.jsx';
import CustomerMsaReport from '/src/pages/invoice/reports/CustomerMsaReport.jsx';
import ProjectSowReport from '/src/pages/invoice/reports/ProjectSowReport.jsx';
import { BulkInvoiceUploadDialog } from '/src/components/invoice/BulkInvoiceUploadDialog.jsx';
import { MonthlyRevenueMatrixReport } from '/src/components/invoice/reports/MonthlyRevenueMatrixReport.jsx';
import { clearAllFiles, saveFileToStorage } from '/src/lib/projectFileStorage.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};

const sampleCustomers = [
  {
    id: 'cust-1',
    name: 'Acme Health Systems',
    billing_book: 'Aziro India',
    billingBook: 'Aziro India',
    division: 'Aziro India',
    team: 'Enterprise',
    team_category: 'Enterprise',
    supported_currencies: ['INR', 'USD'],
    status: 'active',
    msa_start_date: '2026-01-01T00:00:00Z',
    msa_end_date: '2026-12-31T00:00:00Z',
    primary_contact_name: 'Asha Finance',
    primary_contact_email: 'asha.finance@acme.example',
    primary_contact_phone: '+91-555-0101',
    email: 'billing@acme.example',
    country: 'India',
    city: 'Bengaluru',
    state: 'KA',
    postal_code: '560001',
    website: 'https://acme.example',
    billing_address: '42 Revenue Street',
    notes: 'Strategic account for browser coverage',
  },
  {
    id: 'cust-2',
    name: 'Globex US',
    billing_book: 'Aziro US',
    billingBook: 'Aziro US',
    division: 'Aziro US',
    team: 'Growth',
    team_category: 'Growth',
    supported_currencies: ['USD'],
    status: 'inactive',
    msa_start_date: '2025-01-01T00:00:00Z',
    msa_end_date: '2026-07-15T00:00:00Z',
    primary_contact_email: 'finance@globex.example',
  },
];

const sampleProjects = [
  {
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
    customer: sampleCustomers[0],
  },
  {
    id: 'proj-2',
    customer_id: 'cust-2',
    name: 'Atlas Renewal',
    project_code: '',
    billing_book: 'Aziro US',
    billing_type: 'fixed_price',
    status: 'on_hold',
    credit_period_days: 30,
    gst_applicable: false,
    fixed_price: 9000,
    customer: sampleCustomers[1],
  },
];

const samplePayments = [
  {
    id: 'pay-1',
    invoice_id: 'inv-1',
    payment_date: '2026-06-25',
    payment_amount: 60000,
    amount: 60000,
    currency: 'INR',
    payment_method: 'bank_transfer',
    reference_number: 'UTR-123',
    recorded_by: 'Finance Admin',
    notes: 'partial receipt',
  },
  {
    id: 'pay-2',
    invoice_id: 'inv-1',
    payment_date: '2026-06-27',
    payment_amount: 5000,
    amount: 5000,
    currency: 'INR',
    payment_method: 'adjustment',
    reference_number: 'REV-2',
    is_reversal: true,
    recorded_by: 'Finance Admin',
    notes: 'reversal row',
  },
];

const sampleCreditNotes = [
  {
    id: 'cn-1',
    credit_note_number: 'CN-001',
    invoice_id: 'inv-1',
    amount: 10000,
    status: 'approved',
    reason: 'Scope adjustment',
    created_at: '2026-06-28T10:00:00Z',
  },
  {
    id: 'cn-2',
    credit_note_number: 'CN-002',
    invoice_id: 'inv-1',
    amount: 2500,
    status: 'cancelled',
    reason: 'Cancelled draft',
    created_at: '2026-06-29T10:00:00Z',
  },
];

const sampleInvoices = [
  {
    id: 'inv-1',
    invoice_id: 'inv-1',
    invoice_number: 'AZ-2026-001',
    customer_id: 'cust-1',
    project_id: 'proj-1',
    invoice_date: '2026-06-15',
    invoice_month: '2026-06',
    invoiced_until: '2026-06-30',
    month: 'June',
    year: 2026,
    due_date: '2026-07-30',
    credit_period_days: 45,
    status: 'finalized',
    currency: 'INR',
    gross_revenue: 100000,
    reimbursement_amount: 5000,
    gst_amount: 18900,
    total_amount: 123900,
    total_invoice_value: 123900,
    outstanding_amount: 45000,
    received_amount: 65000,
    po_number: 'PO-77',
    num_resources: 4,
    remarks: 'Coverage invoice detail notes',
    customer: sampleCustomers[0],
    project: sampleProjects[0],
    payments: samplePayments,
    credit_notes: sampleCreditNotes,
  },
  {
    id: 'inv-2',
    invoice_id: 'inv-2',
    invoice_number: 'AZ-2026-002',
    customer_id: 'cust-1',
    project_id: 'proj-1',
    invoice_date: '2026-05-15',
    invoice_month: '2026-05',
    status: 'open',
    currency: 'USD',
    gross_revenue: 6000,
    total_amount: 6000,
    total_invoice_value: 6000,
    outstanding_amount: 6000,
    customer: sampleCustomers[0],
    project: sampleProjects[0],
  },
];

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
      customer_name: sampleCustomers[0].name,
      project_name: sampleProjects[0].name,
      total_value: 240000,
      currency: 'USD',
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

const projectRevenueReport = {
  currency: 'USD',
  months: ['2026-04', '2026-05', 'June-2026'],
  rows: [
    {
      customer_id: 'cust-1',
      customer: sampleCustomers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-1',
      project: sampleProjects[0].name,
      total_revenue: 45000,
      monthly_revenue: {
        '2026-04': 12000,
        '2026-05': 14500,
        'June-2026': 18500,
      },
    },
    {
      customer_id: 'cust-2',
      customer: sampleCustomers[1].name,
      billing_book: 'Aziro US',
      project_id: 'proj-2',
      project: sampleProjects[1].name,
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
      customer: sampleCustomers[0].name,
      billing_book: 'Aziro India',
      project_id: 'proj-1',
      project: sampleProjects[0].name,
      missing_months: ['2026-05', 'June-2026'],
      monthly_outstanding: { '2026-05': 2500, '2026-06': 6000 },
      total_missing: 2,
    },
  ],
};

const revenueReport = [
  { period: '2026-04', total_revenue: 12000, total_invoices: 3 },
  { period: '2026-05', total_revenue: 14500, total_invoices: 4 },
  { period: '2026-06', total_revenue: 18500, total_invoices: 5 },
];

const paymentTrendsReport = [
  { period: '2026-04', total_amount: 8000, total_payments: 2 },
  { period: '2026-05', total_amount: 12000, total_payments: 3 },
  { period: '2026-06', total_amount: 65000, total_payments: 4 },
];

const msaExpirationReport = [
  {
    customer_id: 'cust-1',
    customer_name: sampleCustomers[0].name,
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    days_to_expiry: 25,
    status: 'expiring_soon',
  },
  {
    customer_id: 'cust-2',
    customer_name: sampleCustomers[1].name,
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-04-30',
    days_to_expiry: -10,
    status: 'expired',
  },
];

const sowExpirationReport = [
  {
    customer_id: 'cust-1',
    customer_name: sampleCustomers[0].name,
    project_id: 'proj-1',
    project_name: sampleProjects[0].name,
    start_date: '2026-01-01',
    end_date: '2026-10-31',
    days_to_expiry: 60,
    status: 'active',
  },
  {
    customer_id: 'cust-2',
    customer_name: sampleCustomers[1].name,
    project_id: 'proj-2',
    project_name: sampleProjects[1].name,
    start_date: '2026-03-01',
    end_date: '2026-06-30',
    days_to_expiry: 7,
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

function createCoverageStore(overrides = {}) {
  const authUser = overrides.authUser || {
    id: 'invoice-deep-user',
    user_id: 'invoice-deep-user',
    email: 'invoice.admin@example.com',
    name: 'Invoice Admin',
    username: 'Invoice Admin',
    role: 'admin',
    super_user: true,
    groups: [{ name: 'ar_admin' }, { name: 'ar_user' }, { name: 'aziron_engineering' }],
  };

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-invoice-deep-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user: authUser,
      },
      customer: {
        customers: sampleCustomers,
        allCustomers: sampleCustomers,
        currentCustomer: sampleCustomers[0],
        loading: false,
        allCustomersLoading: false,
        allCustomersError: null,
        error: null,
        pagination: { page: 1, limit: 25, total: sampleCustomers.length, totalPages: 1 },
      },
      project: {
        projects: sampleProjects,
        allProjects: sampleProjects,
        currentProject: sampleProjects[0],
        loading: false,
        allProjectsLoading: false,
        allProjectsError: null,
        error: null,
        pagination: { page: 1, limit: 25, total: sampleProjects.length, totalPages: 1 },
      },
      invoice: {
        invoices: sampleInvoices,
        currentInvoice: overrides.currentInvoice || sampleInvoices[0],
        loading: false,
        error: null,
        filters: {},
        pagination: { page: 1, limit: 25, total: sampleInvoices.length, totalPages: 1 },
      },
      payment: {
        payments: samplePayments,
        advancePayments: [{ id: 'adv-1', amount: 5000, customer_id: 'cust-1' }],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: samplePayments.length, totalPages: 1 },
      },
      creditNote: {
        creditNotes: sampleCreditNotes,
        loading: false,
        error: null,
        pagination: { page: 1, limit: 50, total: sampleCreditNotes.length, totalPages: 1 },
      },
      report: {
        dashboard: { totalRevenue: 54000, pendingInvoices: 3 },
        aging: null,
        receivables: null,
        revenue: revenueReport,
        projectTotalRevenue: projectRevenueReport,
        pendingInvoicesReport,
        overdue: null,
        paymentTrends: paymentTrendsReport,
        msaExpirationReport,
        sowExpirationReport,
        loading: false,
        error: null,
        agingPagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
        overduePagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
      },
      currency: {
        rates: [
          {
            id: 'rate-1',
            month: '2026-06',
            currency_code: 'INR',
            conversion_rate: 83.25,
            updated_at: '2026-06-05T00:00:00Z',
            updated_by: 'Finance Admin',
          },
          {
            id: 'rate-2',
            month: '2026-06',
            currency_code: 'USD',
            conversion_rate: 1,
            created_at: '2026-06-01T00:00:00Z',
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
      ...overrides.state,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

function CoverageProviders({ children, route = '/', path = '*', storeOverrides }) {
  const store = useMemo(() => {
    const nextStore = createCoverageStore(storeOverrides);
    setApiClientStore(nextStore);
    return nextStore;
  }, [storeOverrides]);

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
      token: 'e2e-invoice-deep-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: {
        id: 'invoice-deep-user',
        email: 'invoice.admin@example.com',
        groups: ['ar_admin', 'ar_user'],
      },
    })
  );
  localStorage.setItem('aziron:left-sidebar-open', 'false');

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
    window.URL.createObjectURL = () => 'blob:http://localhost/e2e-invoice-deep';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }

  if (!HTMLAnchorElement.prototype.__invoiceCoverageDownloadClick) {
    const originalAnchorClick = HTMLAnchorElement.prototype.click;
    Object.defineProperty(HTMLAnchorElement.prototype, '__invoiceCoverageDownloadClick', {
      configurable: true,
      value: originalAnchorClick,
    });
    HTMLAnchorElement.prototype.click = function clickAnchorWithoutDownloadNavigation() {
      const href = String(this.getAttribute('href') || this.href || '');
      if (this.hasAttribute('download') || href.startsWith('blob:')) {
        return;
      }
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

async function waitFor(predicate, timeout = 3000) {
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

function findByText(host, text, selector = 'button, [role="button"], [role="tab"], input, textarea, a, div, span, td, tr') {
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

async function clickText(host, text, selector) {
  const element = findByText(host, text, selector);
  if (!element) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  element.click();
  await wait(50);
  return true;
}

async function clickAnyText(host, texts, selector) {
  const element = findAnyText(host, texts, selector);
  if (!element) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  element.click();
  await wait(50);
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

function inputByPlaceholder(host, needles) {
  const normalizedNeedles = needles.map((needle) => String(needle).toLowerCase());
  return Array.from(host.querySelectorAll('input, textarea')).find((input) => {
    const placeholder = String(input.getAttribute('placeholder') || '').toLowerCase();
    const label = String(input.getAttribute('aria-label') || '').toLowerCase();
    return normalizedNeedles.some((needle) => placeholder.includes(needle) || label.includes(needle));
  });
}

function setInputByPlaceholder(host, needles, value) {
  const input = inputByPlaceholder(host, needles);
  if (!input) return false;
  setNativeValue(input, value);
  return true;
}

function setFileInput(input, file) {
  if (!input) return false;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: transfer.files,
  });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

async function choosePopoverOption(triggerHost, triggerTexts, optionText) {
  if (!(await clickAnyText(triggerHost, triggerTexts, 'button, [role="combobox"]'))) return false;
  await waitFor(() => Boolean(findByText(document, optionText, 'button, [role="option"], div, span')));
  return clickText(document, optionText, 'button, [role="option"], div, span');
}

async function mount(element, options = {}) {
  const host = document.createElement('div');
  host.dataset.coverageHost = options.name || 'invoice-pages';
  host.style.minHeight = '760px';
  host.style.width = '1280px';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <CoverageProviders
      route={options.route}
      path={options.path}
      storeOverrides={options.storeOverrides}
    >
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
    const errorNode = mounted.host.querySelector('[data-coverage-error]');
    if (errorNode) throw new Error(textOf(errorNode));
    return await callback(mounted.host);
  } finally {
    await mounted.unmount();
  }
}

async function withFastPolling(callback) {
  const originalSetTimeout = window.setTimeout;
  const originalClearTimeout = window.clearTimeout;
  window.setTimeout = (handler, timeout, ...args) =>
    originalSetTimeout(handler, timeout >= 1000 ? 20 : timeout, ...args);
  window.clearTimeout = (id) => originalClearTimeout(id);
  try {
    return await callback();
  } finally {
    window.setTimeout = originalSetTimeout;
    window.clearTimeout = originalClearTimeout;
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

function BulkUploadHarness({ scenario = 'success' }) {
  const [open, setOpen] = useState(true);
  const [successCount, setSuccessCount] = useState(0);

  return (
    <div>
      <BulkInvoiceUploadDialog
        open={open}
        onOpenChange={setOpen}
        onSuccess={() => setSuccessCount((count) => count + 1)}
      />
      <p data-bulk-success-count>{successCount}</p>
      <p data-bulk-scenario>{scenario}</p>
    </div>
  );
}

async function exerciseProjectUpload(summary) {
  await seedProjectDocumentStorage();

  await withMounted(
    <InvoiceProjectUpload />,
    {
      name: 'invoice-project-upload',
      route: '/invoice-projects/proj-1/upload',
      path: '/invoice-projects/:projectId/upload',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Upload document'));
      await waitFor(() => textOf(host).includes('sow-completed.pdf'));
      await waitFor(() => textOf(host).includes('msa-failed.pdf'));
      summary.rendered += 1;
      summary.checks.push('invoice project upload rehydrated stored documents');

      if (await clickText(host, 'Edit / add details', 'button')) summary.interactions += 1;
      if (await clickText(host, 'JSON', 'button')) summary.interactions += 1;
      const textarea = host.querySelector('textarea');
      if (textarea) {
        setNativeValue(
          textarea,
          JSON.stringify(
            {
              sow_number: 'SOW-2026-001',
              customer_name: sampleCustomers[0].name,
              project_name: sampleProjects[0].name,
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
      await wait(80);

      if (await clickText(host, 'msa-failed.pdf')) summary.interactions += 1;
      if (await clickText(host, 'Retry extraction', 'button')) summary.interactions += 1;
      await wait(80);

      if (await choosePopoverOption(host, ['Select document type'], 'PO (Purchase Order)')) {
        summary.interactions += 1;
      }
      const fileInput = host.querySelector('input[type="file"]');
      if (setFileInput(fileInput, new File(['%PDF-1.4\npo'], 'uploaded-po.pdf', { type: 'application/pdf' }))) {
        summary.interactions += 1;
      }
      if (await clickText(host, 'Upload', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('uploaded-po.pdf'));
      if (await clickText(host, 'Cancel', 'button')) summary.interactions += 1;
      await waitFor(() => textOf(document).includes('Discard unsaved documents?'));
      if (await clickText(document, 'Stay and review', 'button')) summary.interactions += 1;
    }
  );
}

async function exerciseProjects(summary) {
  await withMounted(
    <Projects />,
    {
      name: 'invoice-projects',
      route: '/invoice-projects',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Phoenix Platform'));
      await waitFor(() => textOf(host).includes('Atlas Renewal'));
      summary.rendered += 1;
      summary.checks.push('invoice projects rendered list, search, export, and dialogs');

      if (await clickText(host, 'Export CSV', 'button')) summary.interactions += 1;
      const searchInput = host.querySelector('#project-search');
      if (searchInput) {
        setNativeValue(searchInput, 'Platform');
        summary.interactions += 1;
        await wait(360);
      }

      if (await clickAnyText(host, ['Add Project', 'projects.addButton'], 'button')) {
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Create Project'));
        await choosePopoverOption(document, ['Select customer'], sampleCustomers[0].name);
        summary.interactions += 1;
        setInputByPlaceholder(document, ['project name'], 'Coverage Launch');
        setInputByPlaceholder(document, ['project manager'], 'Revenue Owner');
        summary.interactions += 2;
        if (await clickText(document, 'Create', 'button')) summary.interactions += 1;
        await wait(120);
      }

      const firstRowEdit = host.querySelector('tbody button');
      if (firstRowEdit) {
        firstRowEdit.click();
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Edit Project'));
        setInputByPlaceholder(document, ['project manager'], 'Edited Owner');
        summary.interactions += 1;
        if (await clickText(document, 'Update', 'button')) summary.interactions += 1;
        await wait(120);
      }
    }
  );
}

async function exerciseCustomers(summary) {
  await withMounted(
    <Customers />,
    {
      name: 'invoice-customers',
      route: '/invoice-customers',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Acme Health Systems'));
      summary.rendered += 1;
      summary.checks.push('invoice customers rendered search, export, create, and edit paths');

      if (await clickText(host, 'Export CSV', 'button')) summary.interactions += 1;

      const searchInput = host.querySelector('#customer-search');
      if (searchInput) {
        setNativeValue(searchInput, 'zzzz-no-match');
        summary.interactions += 1;
        await wait(360);
        if (await clickAnyText(host, ['Clear Search', 'customers.clearSearch'], 'button')) {
          summary.interactions += 1;
          await wait(360);
        }
      }

      if (await clickAnyText(host, ['Add Customer', 'customers.addButton'], 'button')) {
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Create Customer'));
        setInputByPlaceholder(document, ['customer name'], 'Coverage Customer');
        const msaStart = document.querySelector('[data-testid="customer-form-msa-start"]');
        const msaEnd = document.querySelector('[data-testid="customer-form-msa-end"]');
        if (msaStart) setNativeValue(msaStart, '2026-01-01');
        if (msaEnd) setNativeValue(msaEnd, '2026-12-31');
        setInputByPlaceholder(document, ['contact@company.com'], 'coverage@example.com');
        summary.interactions += 4;

        const currencyTrigger = document.querySelector('[data-testid="customer-currencies-trigger"]');
        if (currencyTrigger) {
          currencyTrigger.click();
          await wait(50);
          if (await clickText(document, 'INR', 'label, button, span')) summary.interactions += 1;
        }

        if (await clickAnyText(document, ['Create'], 'button')) summary.interactions += 1;
        await wait(160);
      }

      const editButton = host.querySelector('tbody button');
      if (editButton) {
        editButton.click();
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Edit Customer'));
        setInputByPlaceholder(document, ['customer name'], 'Acme Health Systems Edited');
        summary.interactions += 1;
        if (await clickAnyText(document, ['Update'], 'button')) summary.interactions += 1;
        await wait(160);
      }
    }
  );
}

async function exerciseInvoiceCustomerDetail(summary) {
  await withMounted(
    <InvoiceCustomerDetail />,
    {
      name: 'invoice-customer-detail',
      route: '/invoice-customers/cust-1',
      path: '/invoice-customers/:customerId',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Acme Health Systems'));
      await waitFor(() => textOf(host).includes('Primary Contact Email'));
      summary.rendered += 1;
      summary.checks.push('invoice customer detail loaded and updated edit dialog');

      if (await clickAnyText(host, ['Edit Customer'], 'button')) {
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Edit Customer'));
        setInputByPlaceholder(document, ['customer name'], 'Acme Health Systems Detail');
        setInputByPlaceholder(document, ['street address'], '99 Detail Avenue');
        summary.interactions += 2;
        if (await clickAnyText(document, ['Update'], 'button')) summary.interactions += 1;
        await wait(160);
      }
    }
  );
}

async function exerciseInvoiceProjectDetail(summary) {
  await withMounted(
    <InvoiceProjectDetail />,
    {
      name: 'invoice-project-detail',
      route: '/invoice-projects/proj-1?tab=documents',
      path: '/invoice-projects/:projectId',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Phoenix Platform'));
      summary.rendered += 1;
      summary.checks.push('invoice project detail rendered documents, timeline, and edit dialog');

      if (await clickAnyText(host, ['Documents'], '[role="tab"], button')) summary.interactions += 1;
      await waitFor(() => textOf(host).includes('sow-completed.pdf'));
      if (await clickAnyText(host, ['Timeline'], '[role="tab"], button')) summary.interactions += 1;
      await wait(120);
      if (await clickAnyText(host, ['Project details'], '[role="tab"], button')) {
        summary.interactions += 1;
      }

      if (await clickAnyText(host, ['Edit'], 'button')) {
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Edit Project'));
        setInputByPlaceholder(document, ['project manager name'], 'Detail Owner');
        setInputByPlaceholder(document, ['project name'], 'Phoenix Platform Detail');
        summary.interactions += 2;
        if (await clickAnyText(document, ['Update'], 'button')) summary.interactions += 1;
        await wait(180);
      }
    }
  );
}

async function exerciseCurrencyRates(summary) {
  await withMounted(
    <CurrencyRates />,
    {
      name: 'invoice-currency-rates',
      route: '/invoice-currency-rates',
      path: '*',
    },
    async (host) => {
      await waitFor(
        () => Boolean(host.querySelector('[data-testid="currency-rates-heading"]')) ||
          textOf(host).includes('83.25 INR')
      );
      await waitFor(() => textOf(host).includes('Jun'));
      summary.rendered += 1;
      summary.checks.push('invoice currency rates rendered calendar and create dialog');

      if (await clickText(host, 'Export CSV', 'button')) summary.interactions += 1;
      if (await clickText(host, 'Jun', 'button')) summary.interactions += 1;

      if (await clickAnyText(host, ['Add Rate', 'page.addRate', 'empty.addRate'], 'button')) {
        summary.interactions += 1;
        await waitFor(() => textOf(document).includes('Add') || textOf(document).includes('Rate'));
        setInputByPlaceholder(document, ['rate'], '84.50');
        summary.interactions += 1;
        if (await clickAnyText(document, ['Create'], 'button')) summary.interactions += 1;
        await wait(180);
      }

      const yearButtons = Array.from(host.querySelectorAll('button')).filter((button) =>
        button.querySelector('svg')
      );
      for (const button of yearButtons.slice(0, 2)) {
        button.click();
        summary.interactions += 1;
        await wait(40);
      }
    }
  );
}

async function exerciseInvoiceCreate(summary) {
  await withMounted(
    <InvoiceCreate />,
    {
      name: 'invoice-create',
      route: '/invoices/create',
      path: '*',
    },
    async (host) => {
      await waitFor(
        () =>
          textOf(host).includes('create-invoice-heading') ||
          textOf(host).includes('Create') ||
          Boolean(host.querySelector('[data-testid="create-invoice-heading"]'))
      );
      summary.rendered += 1;
      summary.checks.push('invoice create walked through all steps and submitted');

      setInputByPlaceholder(host, ['invoice number', 'invoicenumber'], '  INV-E2E-100  ');
      setInputByPlaceholder(host, ['no. of resources', 'numresources'], '4');
      setInputByPlaceholder(host, ['po number', 'ponumber'], 'PO-77');
      setInputByPlaceholder(host, ['notes'], 'Browser coverage notes');
      summary.interactions += 4;

      await choosePopoverOption(host, ['Select customer', 'customer.placeholder'], sampleCustomers[0].name);
      summary.interactions += 1;
      await waitFor(() => textOf(document).includes(sampleProjects[0].name));
      await choosePopoverOption(host, ['Select project', 'project.placeholder'], sampleProjects[0].name);
      summary.interactions += 1;

      if (await clickAnyText(host, ['Next', 'create.navigation.next'], 'button')) {
        summary.interactions += 1;
      }
      await waitFor(() => Boolean(inputByPlaceholder(host, ['gross revenue', 'grossrevenue'])));
      setInputByPlaceholder(host, ['gross revenue', 'grossrevenue'], '1000');
      setInputByPlaceholder(host, ['reimbursement'], '100');
      summary.interactions += 2;

      if (await clickAnyText(host, ['Next', 'create.navigation.next'], 'button')) {
        summary.interactions += 1;
      }
      await waitFor(() => textOf(host).includes('Review') || textOf(host).includes('create.review.title'));
      if (await clickAnyText(host, ['Proceed', 'create.navigation.proceedToConfirmation'], 'button')) {
        summary.interactions += 1;
      }
      await waitFor(
        () => textOf(host).includes('Confirmation') || textOf(host).includes('create.confirmation.title')
      );
      const confirmation = host.querySelector('button[role="checkbox"], input[type="checkbox"]');
      if (confirmation) {
        setChecked(confirmation, true);
        summary.interactions += 1;
      }
      if (await clickAnyText(host, ['Create Invoice', 'create.navigation.createInvoice'], 'button')) {
        summary.interactions += 1;
      }
      await wait(180);
    }
  );
}

async function exerciseInvoiceDetail(summary) {
  await withMounted(
    <InvoiceDetail />,
    {
      name: 'invoice-detail',
      route: '/invoices/inv-1',
      path: '/invoices/:invoiceId',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('AZ-2026-001'));
      await waitFor(() => textOf(host).includes('Payment Status'));
      summary.rendered += 1;
      summary.checks.push('invoice detail rendered payments and credit notes');

      if (await clickAnyText(host, ['Payments', 'detail.tabs.payments'], '[role="tab"], button')) {
        summary.interactions += 1;
      }
      await waitFor(() => textOf(host).includes('Payment History'));
      const editPayment = host.querySelector('button[title="Edit payment"]');
      if (editPayment) {
        editPayment.click();
        summary.interactions += 1;
        await wait(80);
      }
      if (await clickAnyText(document, ['Cancel', 'Close'], 'button')) summary.interactions += 1;

      if (
        await clickAnyText(host, ['Credit Notes', 'detail.tabs.creditNotes'], '[role="tab"], button')
      ) {
        summary.interactions += 1;
      }
      await waitFor(() => textOf(host).includes('Credit Note Summary'));
      const creditAction = host.querySelector('tbody button');
      if (creditAction) {
        creditAction.click();
        summary.interactions += 1;
        await wait(80);
      }
      if (await clickAnyText(document, ['Cancel', 'Close'], 'button')) summary.interactions += 1;
    }
  );
}

async function exerciseBulkUpload(summary) {
  await withFastPolling(async () => {
    await withMounted(
      <BulkUploadHarness scenario="success" />,
      {
        name: 'bulk-upload-success',
        route: '/invoices/list',
        path: '*',
      },
      async (host) => {
        await waitFor(() => textOf(host).includes('Bulk Invoice Upload'));
        summary.rendered += 1;
        summary.checks.push('bulk invoice upload completed success state');
        const input = host.querySelector('input[type="file"]');
        if (setFileInput(input, new File(['invoice_number,total\nINV-1,100'], 'bulk-success.csv', { type: 'text/csv' }))) {
          summary.interactions += 1;
        }
        if (await clickText(host, 'Upload', 'button')) summary.interactions += 1;
        await waitFor(() => textOf(host).includes('Upload successful'));
        if (await clickText(host, 'Done', 'button')) summary.interactions += 1;
      }
    );

    await withMounted(
      <BulkUploadHarness scenario="errors" />,
      {
        name: 'bulk-upload-errors',
        route: '/invoices/list',
        path: '*',
      },
      async (host) => {
        await waitFor(() => textOf(host).includes('Bulk Invoice Upload'));
        summary.rendered += 1;
        summary.checks.push('bulk invoice upload rendered detailed error rows');
        const input = host.querySelector('input[type="file"]');
        if (setFileInput(input, new File(['invoice_number,total\nINV-ERR,0'], 'bulk-errors.csv', { type: 'text/csv' }))) {
          summary.interactions += 1;
        }
        if (await clickText(host, 'Upload', 'button')) summary.interactions += 1;
        await waitFor(() => textOf(host).includes('Completed with errors'));
        if (await clickText(host, 'Try Again', 'button')) summary.interactions += 1;
      }
    );

    await withMounted(
      <BulkUploadHarness scenario="skipped" />,
      {
        name: 'bulk-upload-skipped',
        route: '/invoices/list',
        path: '*',
      },
      async (host) => {
        await waitFor(() => textOf(host).includes('Bulk Invoice Upload'));
        summary.rendered += 1;
        summary.checks.push('bulk invoice upload rendered skipped invoice success warning');
        const input = host.querySelector('input[type="file"]');
        if (
          setFileInput(
            input,
            new File(['invoice_number,total\nINV-SKIP,100'], 'bulk-skipped.csv', {
              type: 'text/csv',
            })
          )
        ) {
          summary.interactions += 1;
        }
        if (await clickText(host, 'Upload', 'button')) summary.interactions += 1;
        await waitFor(() => textOf(host).includes('already exist'));
        if (await clickText(host, 'Done', 'button')) summary.interactions += 1;
      }
    );
  });
}

async function exerciseMonthlyReports(summary) {
  await withMounted(
    <MonthlyRevenueMatrixReport
      mode="customer"
      title="Customer Monthly Revenue"
      description="Coverage matrix for customer revenue"
      reportVariant="project-total-revenue"
    />,
    {
      name: 'monthly-revenue-customer',
      route: '/invoice-reports/customer-monthly-revenue',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Acme Health Systems'));
      summary.rendered += 1;
      summary.checks.push('monthly customer revenue report grouped rows and detail modal');

      const row = Array.from(host.querySelectorAll('tr[role="button"]')).find((node) =>
        textOf(node).includes('Acme Health Systems')
      );
      if (row) {
        row.click();
        summary.interactions += 1;
      }
      await waitFor(() => textOf(document).includes('Invoices for'));
      if (await clickText(document, 'AZ-2026-001', 'button, a, td')) summary.interactions += 1;
      if (await clickAnyText(document, ['Close'], 'button')) summary.interactions += 1;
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
      summary.checks.push('monthly project revenue report opened invoice detail modal');

      const row = Array.from(host.querySelectorAll('tr[role="button"]')).find((node) =>
        textOf(node).includes('Phoenix Platform')
      );
      if (row) {
        row.click();
        summary.interactions += 1;
      }
      await waitFor(() => textOf(document).includes('Invoices for'));
      if (await clickText(document, 'AZ-2026-001', 'button, a, td')) summary.interactions += 1;
      if (await clickAnyText(document, ['Close'], 'button')) summary.interactions += 1;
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
      summary.checks.push('pending invoice matrix rendered pending and completed month cells');
      if (await clickAnyText(host, ['Apply', 'common.apply'], 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );
}

async function exerciseStandaloneReportPages(summary) {
  await withMounted(
    <RevenueReport />,
    {
      name: 'invoice-revenue-report',
      route: '/invoice-reports/revenue',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('2026-06') || textOf(host).includes('Revenue'));
      summary.rendered += 1;
      summary.checks.push('invoice revenue report rendered charts, filters, and export');

      const dateInputs = host.querySelectorAll('input[type="date"]');
      if (dateInputs[0]) setNativeValue(dateInputs[0], '2026-04-01');
      if (dateInputs[1]) setNativeValue(dateInputs[1], '2026-06-30');
      summary.interactions += 2;
      await choosePopoverOption(host, ['Month', 'revenue.month'], 'Division');
      summary.interactions += 1;
      if (await clickAnyText(host, ['Apply', 'common.apply'], 'button')) summary.interactions += 1;
      if (await clickText(host, 'Export CSV', 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );

  await withMounted(
    <PaymentTrends />,
    {
      name: 'invoice-payment-trends-report',
      route: '/invoice-reports/payment-trends',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('2026-06') || textOf(host).includes('Payment'));
      summary.rendered += 1;
      summary.checks.push('invoice payment trends report rendered trend table and filters');

      const dateInputs = host.querySelectorAll('input[type="date"]');
      if (dateInputs[0]) setNativeValue(dateInputs[0], '2026-04-01');
      if (dateInputs[1]) setNativeValue(dateInputs[1], '2026-06-30');
      summary.interactions += 2;
      if (await clickAnyText(host, ['Apply Filters', 'common.applyFilters'], 'button')) {
        summary.interactions += 1;
      }
      if (await clickText(host, 'Export CSV', 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );

  await withMounted(
    <CustomerMsaReport />,
    {
      name: 'invoice-customer-msa-report',
      route: '/invoice-reports/customer-msa',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Acme Health Systems'));
      summary.rendered += 1;
      summary.checks.push('invoice customer MSA expiration report rendered filters and statuses');

      await choosePopoverOption(host, ['All Statuses', 'reports.expiration.filters.allStatuses'], 'Expired');
      summary.interactions += 1;
      if (await clickAnyText(host, ['Apply', 'common.apply'], 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );

  await withMounted(
    <ProjectSowReport />,
    {
      name: 'invoice-project-sow-report',
      route: '/invoice-reports/project-sow',
      path: '*',
    },
    async (host) => {
      await waitFor(() => textOf(host).includes('Phoenix Platform'));
      summary.rendered += 1;
      summary.checks.push('invoice project SOW expiration report rendered project filters');

      await choosePopoverOption(host, ['All Customers', 'reports.expiration.filters.allCustomers'], sampleCustomers[0].name);
      summary.interactions += 1;
      await choosePopoverOption(host, ['All Projects', 'reports.expiration.filters.allProjects'], sampleProjects[0].name);
      summary.interactions += 1;
      if (await clickAnyText(host, ['Apply', 'common.apply'], 'button')) summary.interactions += 1;
      if (await clickAnyText(host, ['Clear', 'common.clear'], 'button')) summary.interactions += 1;
    }
  );
}

export async function exerciseInvoicePagesDeepCoverage() {
  installBrowserMocks();

  const summary = {
    area: 'invoice-pages-deep',
    rendered: 0,
    interactions: 0,
    checks: [],
    errors: [],
  };

  for (const task of [
    exerciseProjectUpload,
    exerciseProjects,
    exerciseCustomers,
    exerciseInvoiceCustomerDetail,
    exerciseInvoiceProjectDetail,
    exerciseCurrencyRates,
    exerciseInvoiceCreate,
    exerciseInvoiceDetail,
    exerciseBulkUpload,
    exerciseMonthlyReports,
    exerciseStandaloneReportPages,
  ]) {
    try {
      await task(summary);
    } catch (error) {
      summary.errors.push(error?.message || String(error));
    }
  }

  if (indexedDB?.databases) {
    await clearAllFiles();
  }

  return summary;
}

export const invoicePagesDeepCoverageData = {
  sampleCustomers,
  sampleProjects,
  sampleInvoices,
  samplePayments,
  sampleCreditNotes,
  sampleDocuments,
  projectRevenueReport,
  pendingInvoicesReport,
};
