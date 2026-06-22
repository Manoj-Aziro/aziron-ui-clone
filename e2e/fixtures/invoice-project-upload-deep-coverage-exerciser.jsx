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
import { BulkInvoiceUploadDialog } from '/src/components/invoice/BulkInvoiceUploadDialog.jsx';
import DynamicMetadataViewer from '/src/components/invoice/DynamicMetadataViewer.jsx';
import MetadataKeyValueEditor from '/src/components/invoice/MetadataKeyValueEditor.jsx';
import { PaymentRecordDialog } from '/src/components/invoice/PaymentRecordDialog.jsx';
import { CreditNoteCreateDialog } from '/src/components/invoice/CreditNoteCreateDialog.jsx';
import { clearAllFiles, saveFileToStorage, updateFileRecord } from '/src/lib/projectFileStorage.js';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};

const adminUser = {
  id: 'invoice-upload-e2e-admin',
  user_id: 'invoice-upload-e2e-admin',
  email: 'invoice.admin@example.com',
  name: 'Invoice Admin',
  role: 'admin',
  super_user: true,
  groups: [{ name: 'ar_admin' }, { name: 'ar_user' }],
};

const nonAdminUser = {
  id: 'invoice-upload-e2e-user',
  email: 'viewer@example.com',
  name: 'Viewer User',
  role: 'user',
  groups: [{ name: 'ar_user' }],
};

const sampleCustomer = {
  id: 'cust-1',
  name: 'Acme Health Systems',
  billing_book: 'Aziro India',
  billingBook: 'Aziro India',
  supported_currencies: ['INR', 'USD'],
  status: 'active',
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
  customer: sampleCustomer,
};

const sampleInvoice = {
  id: 'inv-1',
  invoice_id: 'inv-1',
  invoice_number: 'AZ-2026-001',
  customer_id: 'cust-1',
  project_id: 'proj-1',
  invoice_date: '2026-01-15',
  due_date: '2026-07-30',
  status: 'finalized',
  currency: 'INR',
  gross_revenue: 100000,
  reimbursement_amount: 5000,
  gst_amount: 18900,
  total_amount: 123900,
  total_invoice_value: 123900,
  outstanding_amount: 10000000,
};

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

function createCoverageStore({ user = adminUser, state = {} } = {}) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-invoice-project-upload-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        status: 'success',
        error: null,
        user,
      },
      customer: {
        customers: [sampleCustomer],
        allCustomers: [sampleCustomer],
        currentCustomer: sampleCustomer,
        loading: false,
        allCustomersLoading: false,
        allCustomersError: null,
        error: null,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      },
      project: {
        projects: [sampleProject],
        allProjects: [sampleProject],
        currentProject: sampleProject,
        loading: false,
        allProjectsLoading: false,
        allProjectsError: null,
        error: null,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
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
        payments: [],
        advancePayments: [],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
      },
      creditNote: {
        creditNotes: [],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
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
      ...state,
    },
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

let activeRoot = null;

function hostNode() {
  let host = document.getElementById('invoice-project-upload-deep-root');
  if (!host) {
    host = document.createElement('div');
    host.id = 'invoice-project-upload-deep-root';
    host.style.cssText = 'min-height: 100vh; padding: 16px;';
    document.body.appendChild(host);
  }
  return host;
}

async function cleanupRender() {
  if (activeRoot) {
    activeRoot.unmount();
    activeRoot = null;
    await wait(0);
  }
  const host = hostNode();
  host.innerHTML = '';
}

async function mount(element, options = {}) {
  await cleanupRender();
  const host = hostNode();
  activeRoot = createRoot(host);
  activeRoot.render(<CoverageProviders {...options}>{element}</CoverageProviders>);
  await wait(0);
  return host;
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
      token: 'e2e-invoice-project-upload-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: adminUser,
    })
  );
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
    window.URL.createObjectURL = () => 'blob:http://localhost/e2e-invoice-project-upload';
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = noop;
  }

  if (!HTMLAnchorElement.prototype.__invoiceProjectUploadDownloadClick) {
    const originalAnchorClick = HTMLAnchorElement.prototype.click;
    Object.defineProperty(HTMLAnchorElement.prototype, '__invoiceProjectUploadDownloadClick', {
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

async function waitFor(predicate, timeout = 5000) {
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

async function requireCondition(predicate, message, timeout = 5000) {
  const ok = await waitFor(predicate, timeout);
  if (!ok) throw new Error(message);
}

function textOf(node) {
  return String(node?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findByText(
  host,
  text,
  selector = 'button, [role="button"], [role="option"], [role="combobox"], input, textarea, a, div, span, td, tr'
) {
  const needle = String(text).toLowerCase();
  return Array.from(host.querySelectorAll(selector)).find((node) =>
    textOf(node).toLowerCase().includes(needle)
  );
}

function findButton(text) {
  const needle = String(text).toLowerCase();
  return Array.from(document.querySelectorAll('button')).find((button) =>
    textOf(button).toLowerCase().includes(needle)
  );
}

function findEnabledButton(text) {
  const needle = String(text).toLowerCase();
  return Array.from(document.querySelectorAll('button')).find(
    (button) => !button.disabled && textOf(button).toLowerCase().includes(needle)
  );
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

async function clickText(text, selector) {
  return clickElement(findByText(document, text, selector));
}

async function clickButton(text) {
  return clickElement(findEnabledButton(text) || findButton(text));
}

function setNativeValue(element, value) {
  if (!element) throw new Error(`Missing input for value "${value}"`);
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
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

function makeFile(name, size = 128, type = 'application/pdf') {
  const file = new File([new Blob([new Uint8Array(size)], { type })], name, { type });
  Object.defineProperty(file, 'size', { configurable: true, value: size });
  return file;
}

async function chooseDocumentType(label = 'PO (Purchase Order)') {
  const trigger =
    document.querySelector('[role="combobox"]') ||
    findByText(document, 'Select document type', 'button')?.closest('button');
  await clickElement(trigger);
  await requireCondition(
    () => Boolean(findByText(document, label, '[role="option"], [data-radix-select-item]')),
    `missing document type ${label}`
  );
  const optionText = findByText(document, label, '[role="option"], [data-radix-select-item]');
  await clickElement(optionText?.closest('[role="option"]') || optionText);
  await requireCondition(
    () =>
      textOf(document.body).includes(label) || textOf(document.body).includes(label.split(' ')[0]),
    `document type ${label} was not selected`
  );
}

function firstInputByPlaceholder(placeholder) {
  return Array.from(document.querySelectorAll('input, textarea')).find(
    (input) => input.getAttribute('placeholder') === placeholder
  );
}

function firstMoneyInput() {
  return firstInputByPlaceholder('0.00') || document.querySelector('input[inputmode="decimal"]');
}

function allInputsByPlaceholder(placeholder) {
  return Array.from(document.querySelectorAll('input, textarea')).filter(
    (input) => input.getAttribute('placeholder') === placeholder
  );
}

function PaymentHarness({ user = adminUser, invoice = sampleInvoice, initialPayment = null }) {
  const [open, setOpen] = useState(true);
  const [successes, setSuccesses] = useState(0);
  return (
    <div>
      <span data-payment-successes>{successes}</span>
      <button type="button" onClick={() => setOpen(true)}>
        Open payment
      </button>
      <PaymentRecordDialog
        invoice={invoice}
        open={open}
        onOpenChange={setOpen}
        onSuccess={() => setSuccesses((value) => value + 1)}
        initialPayment={initialPayment}
      />
      <span data-user-kind>{user.id}</span>
    </div>
  );
}

function CreditNoteHarness({
  user = adminUser,
  invoice = sampleInvoice,
  currentOutstanding = 118000,
  initialCreditNote = null,
}) {
  const [open, setOpen] = useState(true);
  const [successes, setSuccesses] = useState(0);
  return (
    <div>
      <span data-credit-note-successes>{successes}</span>
      <button type="button" onClick={() => setOpen(true)}>
        Open credit note
      </button>
      <CreditNoteCreateDialog
        invoice={invoice}
        currentOutstanding={currentOutstanding}
        open={open}
        onOpenChange={setOpen}
        onSuccess={() => setSuccesses((value) => value + 1)}
        initialCreditNote={initialCreditNote}
      />
      <span data-user-kind>{user.id}</span>
    </div>
  );
}

function BulkHarness() {
  const [open, setOpen] = useState(true);
  const [successes, setSuccesses] = useState(0);
  return (
    <div>
      <span data-bulk-successes>{successes}</span>
      <button type="button" onClick={() => setOpen(true)}>
        Open bulk
      </button>
      <BulkInvoiceUploadDialog
        open={open}
        onOpenChange={setOpen}
        onSuccess={() => setSuccesses((value) => value + 1)}
      />
    </div>
  );
}

function MetadataEditorHarness() {
  const [value, setValue] = useState(
    JSON.stringify(
      {
        active: true,
        count: 3,
        nested: { owner: 'Finance', approved: false },
        line_items: [{ name: 'Build', amount: 100 }],
      },
      null,
      2
    )
  );
  return (
    <div>
      <button
        type="button"
        data-external-editor-update
        onClick={() => setValue(JSON.stringify({ external: 'yes', amount: 42 }, null, 2))}
      >
        External update
      </button>
      <output data-editor-value>{value}</output>
      <MetadataKeyValueEditor value={value} onChange={setValue} />
    </div>
  );
}

async function exerciseDynamicMetadataViewer(summary) {
  await mount(<DynamicMetadataViewer fileInfo={null} metadata={{}} loading={true} />);
  summary.rendered += 1;
  await wait(50);

  await mount(
    <DynamicMetadataViewer
      fileInfo={{
        id: 'doc-empty',
        documentType: 'SOW',
        fileName: 'empty.pdf',
        extractionStatus: 'completed',
      }}
      metadata={{}}
      loading={false}
    />
  );
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('No metadata extracted yet.'),
    'empty metadata state missing'
  );

  function ViewerHarness() {
    const [metadata, setMetadata] = useState({
      parties: {
        customer_name: 'Acme Health Systems',
        signed_date: '2026-06-01',
        active: true,
        nullable: null,
      },
      financials: {
        total_value: 125000,
        gst_rate_percent: 18,
        terms: { billing: 'Net 45', empty: '' },
      },
      deliverables: ['Platform build', 'Support handoff'],
      line_items: [
        { description: 'Engineering services', amount: 75000 },
        { description: 'Support services', amount: 50000 },
      ],
      mixed_values: ['onsite', { phase: 'remote' }],
      empty_array: [],
    });
    return (
      <div>
        <output data-metadata-json>{JSON.stringify(metadata)}</output>
        <DynamicMetadataViewer
          fileInfo={{
            id: 'doc-rich-123456',
            documentType: 'PO',
            fileName: 'rich-metadata.pdf',
            fileSize: 2048,
            version: 4,
            extractionStatus: 'completed',
            azironCollectionId: 'collection-rich-123456',
            createdAt: '2026-06-18T10:30:00Z',
          }}
          metadata={metadata}
          loading={false}
          editable
          onMetadataChange={setMetadata}
        />
      </div>
    );
  }

  await mount(<ViewerHarness />);
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Acme Health Systems'),
    'metadata fact missing'
  );
  await requireCondition(
    () => textOf(document.body).includes('Engineering services'),
    'metadata table missing'
  );

  const editButtons = Array.from(document.querySelectorAll('button[title="Edit value"]'));
  if (editButtons[0]) {
    await clickElement(editButtons[0]);
    const input = document.querySelector('input[autofocus], input');
    setNativeValue(input, 'Globex Edited');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    summary.interactions += 2;
  }
  await requireCondition(
    () => document.querySelector('[data-metadata-json]')?.textContent?.includes('Globex Edited'),
    'inline metadata edit did not update'
  );
  summary.checks.push('dynamic metadata viewer rendered loading, empty, rich and editable states');
}

async function exerciseMetadataEditor(summary) {
  await mount(<MetadataEditorHarness />);
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Add field'),
    'metadata editor missing'
  );

  await clickText('object', 'button');
  await requireCondition(
    () => Boolean(document.querySelector('textarea')),
    'complex editor textarea missing'
  );
  const complexTextarea = document.querySelector('textarea');
  setNativeValue(complexTextarea, '{bad json');
  summary.interactions += 2;

  await clickButton('Add field');
  await wait(25);
  const keyInputs = allInputsByPlaceholder('field_name');
  const valueInputs = allInputsByPlaceholder('value');
  setNativeValue(keyInputs[keyInputs.length - 1], 'new_flag');
  setNativeValue(valueInputs[valueInputs.length - 1], 'true');
  summary.interactions += 3;

  const removeButton = Array.from(document.querySelectorAll('button[title="Remove field"]')).pop();
  await clickElement(removeButton);
  await clickElement(document.querySelector('[data-external-editor-update]'));
  await requireCondition(
    () => document.querySelector('[data-editor-value]')?.textContent?.includes('external'),
    'external metadata editor update missing'
  );
  summary.interactions += 2;
  summary.checks.push(
    'metadata key value editor handled complex, add, remove and external updates'
  );
}

async function exerciseProjectUploadPage(summary) {
  await clearAllFiles().catch(() => {});
  await saveFileToStorage(
    'rehydrated-complete',
    makeFile('coverage-po.pdf', 1024, 'application/pdf'),
    {
      projectId: 'proj-1',
      documentType: 'PO',
      savedDocId: 'doc-page-upload-1',
      extractionStatus: 'pending',
    }
  );
  await updateFileRecord('rehydrated-complete', {
    savedDocId: 'doc-page-upload-1',
    extractionStatus: 'pending',
  });
  await saveFileToStorage(
    'rehydrated-failed',
    makeFile('failed-extraction.pdf', 768, 'application/pdf'),
    {
      projectId: 'proj-1',
      documentType: 'MSA',
      savedDocId: 'doc-page-failed',
      extractionStatus: 'pending',
    }
  );
  await updateFileRecord('rehydrated-failed', {
    savedDocId: 'doc-page-failed',
    extractionStatus: 'pending',
  });

  await mount(<InvoiceProjectUpload />, {
    route: '/invoice-projects/proj-1/upload',
    path: '/invoice-projects/:projectId/upload',
  });
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Upload document'),
    'project upload page missing'
  );

  const projectFileInput = document.querySelector(
    'input[type="file"][accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"]'
  );
  setFileInput(projectFileInput, makeFile('too-large.pdf', 26 * 1024 * 1024));
  await requireCondition(
    () => textOf(document.body).includes('exceeds the 25 MB limit'),
    'large file warning missing'
  );

  await requireCondition(
    () => textOf(document.body).includes('Document information'),
    'document information missing'
  );
  await requireCondition(
    () => textOf(document.body).includes('Engineering services'),
    'completed metadata did not render',
    8000
  );

  await clickButton('Edit / add details');
  await requireCondition(() => textOf(document.body).includes('Add field'), 'editor panel missing');
  await clickButton('Add field');
  await wait(25);
  const keyInputs = allInputsByPlaceholder('field_name');
  const valueInputs = allInputsByPlaceholder('value');
  setNativeValue(keyInputs[keyInputs.length - 1], 'reviewed_by');
  setNativeValue(valueInputs[valueInputs.length - 1], 'Coverage Bot');

  await clickButton('JSON');
  const jsonTextarea = Array.from(document.querySelectorAll('textarea')).find((textarea) =>
    textarea.value.includes('reviewed_by')
  );
  setNativeValue(jsonTextarea, '{bad json');
  await clickButton('Save changes');
  await wait(50);
  setNativeValue(
    jsonTextarea,
    JSON.stringify(
      { identity: { document_number: 'PO-2026-77' }, reviewed_by: 'Coverage Bot' },
      null,
      2
    )
  );
  await clickButton('Save changes');
  await requireCondition(
    () => textOf(document.body).includes('Edit / add details'),
    'metadata save did not leave edit mode',
    5000
  );

  await clickButton('Next');
  await requireCondition(
    () => textOf(document.body).includes('failed-extraction.pdf'),
    'failed document was not selected'
  );
  await requireCondition(
    () => textOf(document.body).includes('Extraction failed'),
    'failed extraction state missing',
    8000
  );
  await clickButton('Retry extraction');
  await requireCondition(
    () => textOf(document.body).includes('Extracting') || textOf(document.body).includes('Pending'),
    'retry state missing'
  );
  await clickButton('Remove this file');
  await requireCondition(
    () => !textOf(document.body).includes('failed-extraction.pdf'),
    'failed file was not removed',
    5000
  );

  summary.interactions += 15;
  summary.checks.push('project upload completed and metadata editor saved');
}

async function exerciseBulkInvoiceUpload(summary) {
  await mount(<BulkHarness />);
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Bulk Invoice Upload'),
    'bulk dialog missing'
  );

  await clickText('Download CSV template', 'button');

  const csvInput = document.querySelector('input[type="file"][accept=".csv"]');
  setFileInput(csvInput, makeFile('not-a-csv.png', 100, 'image/png'));
  await requireCondition(
    () => textOf(document.body).includes('Only CSV files are supported.'),
    'bulk csv validation missing'
  );

  setFileInput(csvInput, makeFile('bulk-active-job.csv', 120, 'text/csv'));
  await clickButton('Upload');
  await requireCondition(
    () => textOf(document.body).includes('job-open-42'),
    'active job upload error missing'
  );

  setFileInput(csvInput, makeFile('bulk-errors.csv', 120, 'text/csv'));
  await clickButton('Upload');
  await requireCondition(
    () => textOf(document.body).includes('Completed with errors'),
    'bulk detailed errors missing',
    8000
  );
  await requireCondition(
    () => textOf(document.body).includes('INV-ERR'),
    'bulk failed row missing'
  );
  await clickButton('Try Again');

  const csvInputAfterErrors = document.querySelector('input[type="file"][accept=".csv"]');
  setFileInput(csvInputAfterErrors, makeFile('bulk-system-fail.csv', 120, 'text/csv'));
  await clickButton('Upload');
  await requireCondition(
    () => textOf(document.body).includes('Upload failed'),
    'bulk system failure missing',
    8000
  );
  await clickButton('Try Again');

  const csvInputAfterFailure = document.querySelector('input[type="file"][accept=".csv"]');
  setFileInput(csvInputAfterFailure, makeFile('bulk-skipped.csv', 120, 'text/csv'));
  await clickButton('Upload');
  await requireCondition(
    () => textOf(document.body).includes('Upload successful'),
    'bulk skipped success missing',
    8000
  );
  await requireCondition(
    () => textOf(document.body).includes('INV-SKIP'),
    'bulk skipped row missing'
  );
  await clickButton('Done');

  await mount(<BulkHarness />, { user: nonAdminUser });
  await requireCondition(
    () => textOf(document.body).includes('Bulk Invoice Upload'),
    'non-admin bulk dialog missing'
  );
  const uploadButton = findButton('Upload');
  if (!uploadButton?.disabled) throw new Error('non-admin bulk upload button was not disabled');

  summary.interactions += 10;
  summary.checks.push('bulk invoice upload showed errors, failure and skipped success');
}

async function exercisePaymentAndCreditDialogs(summary) {
  await mount(<PaymentHarness />, { user: adminUser });
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Record Payment'),
    'payment create dialog missing'
  );
  const paymentAmount = firstMoneyInput();
  setNativeValue(paymentAmount, '1234567');
  await requireCondition(
    () => paymentAmount.value.includes('12,34,567'),
    'INR money grouping missing'
  );
  setNativeValue(paymentAmount, '500');
  const paymentReference = firstInputByPlaceholder('e.g. TXN-12345');
  const paymentNotes = firstInputByPlaceholder('Additional notes about this payment...');
  if (paymentReference) setNativeValue(paymentReference, 'UTR-COVERAGE');
  if (paymentNotes) setNativeValue(paymentNotes, 'Browser coverage payment');
  await clickButton('Record Payment');
  await requireCondition(
    () => document.querySelector('[data-payment-successes]')?.textContent === '1',
    'payment create success missing',
    8000
  );

  await mount(
    <PaymentHarness
      initialPayment={{
        id: 'pay-1',
        payment_date: '2026-02-01T00:00:00Z',
        payment_amount: 250,
        payment_method: 'Check',
        reference_number: 'OLD-REF',
        remarks: 'old notes',
      }}
    />,
    { user: adminUser }
  );
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Edit Payment'),
    'payment edit dialog missing'
  );
  setNativeValue(firstMoneyInput(), '1500');
  await clickButton('Save Changes');
  await requireCondition(
    () => document.querySelector('[data-payment-successes]')?.textContent === '1',
    'payment edit success missing',
    8000
  );

  await mount(<PaymentHarness user={nonAdminUser} />, { user: nonAdminUser });
  summary.rendered += 1;
  await requireCondition(
    () => Boolean(firstMoneyInput()),
    'non-admin payment amount input missing'
  );
  setNativeValue(firstMoneyInput(), '100');
  await clickButton('Record Payment');
  await wait(100);

  await mount(<CreditNoteHarness currentOutstanding={118000} />, { user: adminUser });
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Create Credit Note'),
    'credit note create dialog missing'
  );
  setNativeValue(firstInputByPlaceholder('CN-US-2026-001'), 'CN-E2E-001');
  setNativeValue(firstMoneyInput(), '1000');
  setNativeValue(
    firstInputByPlaceholder('Reason for creating this credit note...'),
    'Coverage adjustment'
  );
  await clickButton('Create Credit Note');
  await requireCondition(
    () => document.querySelector('[data-credit-note-successes]')?.textContent === '1',
    'credit note create success missing',
    8000
  );

  await mount(
    <CreditNoteHarness
      currentOutstanding={117410}
      initialCreditNote={{
        id: 'cn-1',
        credit_note_number: 'CN-001',
        credit_date: '2026-02-01T00:00:00Z',
        amount: 500,
        reason: 'Existing adjustment',
        credit_type: 'partial',
      }}
    />,
    { user: adminUser }
  );
  summary.rendered += 1;
  await requireCondition(
    () => textOf(document.body).includes('Edit Credit Note'),
    'credit note edit dialog missing'
  );
  setNativeValue(firstMoneyInput(), '750');
  await clickButton('Save Changes');
  await requireCondition(
    () => document.querySelector('[data-credit-note-successes]')?.textContent === '1',
    'credit note edit success missing',
    8000
  );

  await mount(<CreditNoteHarness currentOutstanding={0} />, { user: adminUser });
  summary.rendered += 1;
  const createButton = findButton('Create Credit Note');
  if (!createButton?.disabled)
    throw new Error('zero outstanding credit note button was not disabled');

  await mount(<CreditNoteHarness user={nonAdminUser} currentOutstanding={118000} />, {
    user: nonAdminUser,
  });
  summary.rendered += 1;
  setNativeValue(firstInputByPlaceholder('CN-US-2026-001'), 'CN-NONADMIN');
  setNativeValue(firstMoneyInput(), '25');
  setNativeValue(
    firstInputByPlaceholder('Reason for creating this credit note...'),
    'Unauthorized branch'
  );
  await clickButton('Create Credit Note');
  await wait(100);

  summary.interactions += 17;
  summary.checks.push('payment and credit note dialogs submitted create and edit flows');
}

export async function exerciseInvoiceProjectUploadDeepCoverage() {
  installBrowserMocks();

  const summary = {
    rendered: 0,
    interactions: 0,
    checks: [],
    errors: [],
  };

  const scenarios = [
    ['dynamic metadata viewer', () => exerciseDynamicMetadataViewer(summary)],
    ['metadata key value editor', () => exerciseMetadataEditor(summary)],
    ['project upload page', () => exerciseProjectUploadPage(summary)],
    ['bulk invoice upload', () => exerciseBulkInvoiceUpload(summary)],
    ['payment and credit note dialogs', () => exercisePaymentAndCreditDialogs(summary)],
  ];

  for (const [name, run] of scenarios) {
    try {
      await run();
    } catch (error) {
      summary.errors.push(`${name}: ${error?.message || error}`);
    }
  }

  await cleanupRender();
  return summary;
}
