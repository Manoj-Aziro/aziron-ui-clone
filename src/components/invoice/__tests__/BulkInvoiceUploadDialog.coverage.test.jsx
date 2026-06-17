import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Hoisted shared mock state ----
const mockState = vi.hoisted(() => ({
  dispatch: vi.fn(),
  isArAdmin: vi.fn(() => true),
  authUser: { id: 'u1' },
}));

// dispatch(thunk).unwrap() pattern. The thunk action creator returns the raw
// payload (the File). dispatch returns an object exposing .unwrap() that resolves
// or rejects based on the configured queue.
const dispatchQueue = vi.hoisted(() => ({ resolve: null, reject: null }));

vi.mock('react-redux', () => ({
  useDispatch: () => mockState.dispatch,
  useSelector: (selector) => selector({ auth: { user: mockState.authUser } }),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  bulkUploadInvoices: vi.fn((file) => ({ type: 'invoice/bulkUpload', payload: file })),
}));

// invoiceApiService mock surface
const apiMock = vi.hoisted(() => ({
  getBulkUploadStatus: vi.fn(),
  getBulkUploadErrors: vi.fn(),
}));
vi.mock('@/services/invoiceApiService', () => ({
  getBulkUploadStatus: (...a) => apiMock.getBulkUploadStatus(...a),
  getBulkUploadErrors: (...a) => apiMock.getBulkUploadErrors(...a),
}));

vi.mock('@/hooks/use-auth', () => ({
  isArAdmin: (...args) => mockState.isArAdmin(...args),
}));

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

const downloadMock = vi.hoisted(() => ({ downloadBlob: vi.fn() }));
vi.mock('@/utils/download-util', () => ({ downloadBlob: (...a) => downloadMock.downloadBlob(...a) }));

// Keep the real validateFile / getErrorMessage behaviour (they are simple & pure),
// but we mock @/utils because the barrel pulls in heavy deps.
vi.mock('@/utils', () => ({
  validateFile: (file, opts = {}) => {
    const { maxSizeMB = 5 } = opts;
    if (file.size > maxSizeMB * 1024 * 1024) {
      return `File "${file.name}" exceeds ${maxSizeMB}MB size limit.`;
    }
    return null;
  },
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (error, fallback = 'Something went wrong') => {
    if (!error) return fallback;
    if (typeof error === 'string') return error;
    if (error instanceof Error) return error.message;
    if (typeof error === 'object') {
      for (const k of ['error', 'message', 'detail', 'title']) {
        if (typeof error[k] === 'string' && error[k].trim()) return error[k];
      }
      try {
        return JSON.stringify(error);
      } catch {
        return fallback;
      }
    }
    return String(error);
  },
}));

vi.mock('lucide-react', () => ({
  Upload: (props) => <svg data-testid="icon-upload" {...props} />,
  FileText: (props) => <svg data-testid="icon-file" {...props} />,
  CheckCircle2: (props) => <svg data-testid="icon-check" {...props} />,
  AlertCircle: (props) => <svg data-testid="icon-alert" {...props} />,
  X: (props) => <svg data-testid="icon-x" {...props} />,
}));

// Lightweight Dialog mock: renders children when `open`, and exposes a test-only
// button that lets us invoke onOpenChange(true) (Radix never fires that for a
// controlled-open dialog, so we need this to cover the AR-admin open guard).
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, onOpenChange, children }) => (
    <div data-testid="dialog">
      <button
        type="button"
        data-testid="dialog-open-true"
        onClick={() => onOpenChange(true)}
      >
        open-true
      </button>
      {open ? children : null}
    </div>
  ),
  DialogContent: ({ children, className }) => (
    <div data-testid="dialog-content" className={className}>
      {children}
    </div>
  ),
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
  DialogClose: ({ children }) => <div>{children}</div>,
  DialogTrigger: ({ children }) => <div>{children}</div>,
}));

// Mock DropZone to a simple element that exposes a button to trigger onDrop.
vi.mock('@/components/drop-zone', () => ({
  default: ({ onDrop, children, className }) => (
    <div data-testid="dropzone" className={className}>
      <button
        type="button"
        data-testid="dropzone-drop"
        onClick={() => onDrop(window.__dropFiles ?? [])}
      >
        drop
      </button>
      {children}
    </div>
  ),
}));

import { BulkInvoiceUploadDialog } from '@/components/invoice/BulkInvoiceUploadDialog';
import { bulkUploadInvoices } from '@/redux/slices/invoiceSlice';

function makeFile({ name = 'invoices.csv', type = 'text/csv', size = 100 } = {}) {
  const f = new File(['a,b,c\n1,2,3'], name, { type });
  // Override size deterministically when needed.
  Object.defineProperty(f, 'size', { value: size });
  return f;
}

// Configure dispatch().unwrap() to resolve with given value.
function dispatchResolves(value) {
  mockState.dispatch.mockImplementation(() => ({
    unwrap: () => Promise.resolve(value),
  }));
}
function dispatchRejects(err) {
  mockState.dispatch.mockImplementation(() => ({
    unwrap: () => Promise.reject(err),
  }));
}

function renderDialog(props = {}) {
  const onOpenChange = vi.fn();
  const onSuccess = vi.fn();
  const utils = render(
    <BulkInvoiceUploadDialog
      open
      onOpenChange={onOpenChange}
      onSuccess={onSuccess}
      {...props}
    />
  );
  return { ...utils, onOpenChange, onSuccess };
}

// Select a file via the hidden input change handler.
async function selectFile(file) {
  window.__dropFiles = [file];
  fireEvent.click(screen.getByTestId('dropzone-drop'));
}

// Flush a chain of microtasks/timers (used with fake timers). Several poll
// callbacks contain multiple sequential awaits; advance a few zero-ticks to
// settle them all.
async function flush(times = 8) {
  for (let i = 0; i < times; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await vi.advanceTimersByTimeAsync(0);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  mockState.isArAdmin.mockReturnValue(true);
  mockState.authUser = { id: 'u1' };
  window.__dropFiles = [];
  dispatchResolves({ job_id: 'job-1' });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('BulkInvoiceUploadDialog - rendering & permissions', () => {
  it('renders idle state for AR admin', () => {
    renderDialog();
    expect(screen.getByText('Bulk Invoice Upload')).toBeInTheDocument();
    expect(screen.getByText(/Drop your CSV here/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload/i })).toBeDisabled();
  });

  it('disables upload button when user is not AR admin', () => {
    mockState.isArAdmin.mockReturnValue(false);
    renderDialog();
    expect(screen.getByRole('button', { name: /Upload/i })).toBeDisabled();
  });

  it('blocks open for non AR admin: toasts and forces close', () => {
    mockState.isArAdmin.mockReturnValue(false);
    const { onOpenChange } = renderDialog({ open: false });
    fireEvent.click(screen.getByTestId('dialog-open-true'));
    expect(toastMock.error).toHaveBeenCalledWith('Only AR Admin can bulk upload invoices.');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('allows open for AR admin and forwards onOpenChange(true)', () => {
    mockState.isArAdmin.mockReturnValue(true);
    const { onOpenChange } = renderDialog({ open: false });
    fireEvent.click(screen.getByTestId('dialog-open-true'));
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});

describe('BulkInvoiceUploadDialog - file selection & validation', () => {
  it('accepts a valid csv file and shows it', async () => {
    renderDialog();
    await selectFile(makeFile({ name: 'good.csv', size: 2048 }));
    expect(await screen.findByText('good.csv')).toBeInTheDocument();
    expect(screen.getByText('2.0 KB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Upload$/i })).toBeEnabled();
  });

  it('rejects a non-csv file with an error message', async () => {
    renderDialog();
    await selectFile(makeFile({ name: 'photo.png', type: 'image/png' }));
    expect(await screen.findByText('Only CSV files are supported.')).toBeInTheDocument();
  });

  it('accepts csv by extension even with non-csv mime', async () => {
    renderDialog();
    await selectFile(makeFile({ name: 'data.CSV', type: '' }));
    expect(await screen.findByText('data.CSV')).toBeInTheDocument();
  });

  it('rejects a file exceeding the 5MB size limit', async () => {
    renderDialog();
    await selectFile(makeFile({ name: 'big.csv', size: 6 * 1024 * 1024 }));
    expect(await screen.findByText(/exceeds 5MB size limit/)).toBeInTheDocument();
  });

  it('ignores drop with empty file list', async () => {
    renderDialog();
    window.__dropFiles = [];
    fireEvent.click(screen.getByTestId('dropzone-drop'));
    // Still idle, no file shown
    expect(screen.queryByText(/KB$/)).not.toBeInTheDocument();
  });

  it('selects file through the hidden input change handler', async () => {
    renderDialog();
    // DialogContent is rendered into a portal on document.body.
    const input = document.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    const file = makeFile({ name: 'fromInput.csv', size: 1024 });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText('fromInput.csv')).toBeInTheDocument();
    // input value reset to ''
    expect(input.value).toBe('');
  });

  it('input change with no file does nothing', async () => {
    renderDialog();
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [] } });
    expect(screen.queryByText(/KB$/)).not.toBeInTheDocument();
  });

  it('removes a selected file via the X button', async () => {
    renderDialog();
    await selectFile(makeFile({ name: 'remove.csv', size: 1024 }));
    expect(await screen.findByText('remove.csv')).toBeInTheDocument();
    // The file row's remove button sits next to the filename text.
    const fileRow = screen.getByText('remove.csv').closest('div');
    const removeBtn = within(fileRow).getByTestId('icon-x').closest('button');
    fireEvent.click(removeBtn);
    await waitFor(() => expect(screen.queryByText('remove.csv')).not.toBeInTheDocument());
  });

  it('clicking the dropzone inner area triggers the hidden input click', async () => {
    renderDialog();
    // The inner clickable div lives inside the dropzone; clicking "browse" text area
    const browse = screen.getByText(/Drop your CSV here/).closest('div');
    // jsdom: input.click is a noop but should not throw
    fireEvent.click(browse);
    expect(screen.getByText('Bulk Invoice Upload')).toBeInTheDocument();
  });
});

describe('BulkInvoiceUploadDialog - template download', () => {
  it('downloads the CSV template', () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: /Download CSV template/i }));
    expect(downloadMock.downloadBlob).toHaveBeenCalledTimes(1);
    const [blob, filename] = downloadMock.downloadBlob.mock.calls[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(filename).toBe('invoice-bulk-upload-template.csv');
  });
});

describe('BulkInvoiceUploadDialog - cancel / close', () => {
  it('cancel button calls onOpenChange(false)', () => {
    const { onOpenChange } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('BulkInvoiceUploadDialog - upload flow', () => {
  it('uploads, polls to completed success, fires onSuccess and toast', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: false,
      created_invoice_count: 3,
      progress: { percent: 100, total: 3, succeeded: 3, failed: 0, skipped: 0 },
    });
    const { onSuccess } = renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    // file now selected
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));

    // flush dispatch().unwrap() microtasks -> processing phase
    await flush();
    expect(bulkUploadInvoices).toHaveBeenCalled();
    expect(screen.getByText('Processing…')).toBeInTheDocument();

    // advance poll timer
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    expect(apiMock.getBulkUploadStatus).toHaveBeenCalledWith('job-1');
    expect(toastMock.success).toHaveBeenCalledWith(
      'Bulk upload complete — 3 invoice(s) created.'
    );
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Upload successful')).toBeInTheDocument();
    expect(screen.getByText('3 invoice(s) created successfully')).toBeInTheDocument();
  });

  it('handles upload thunk rejection with active_job_id', async () => {
    dispatchRejects({ message: 'Upload failed.', active_job_id: 'busy-9' });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    expect(
      await screen.findByText('Upload failed. (Active job: busy-9)')
    ).toBeInTheDocument();
    // Back to idle phase: upload button visible again
    expect(screen.getByRole('button', { name: /^Upload$/i })).toBeInTheDocument();
  });

  it('handles upload thunk rejection without message (uses getErrorMessage fallback)', async () => {
    dispatchRejects({ detail: 'Server boom' });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    expect(await screen.findByText('Server boom')).toBeInTheDocument();
  });

  it('polls multiple times while processing (in-progress then completed)', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus
      .mockResolvedValueOnce({
        status: 'processing',
        progress: { percent: 50, total: 4, succeeded: 2, failed: 0 },
      })
      .mockResolvedValueOnce({
        status: 'completed',
        has_errors: false,
        created_invoice_count: 4,
        progress: { percent: 100, total: 4, succeeded: 4, failed: 0, skipped: 0 },
      });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();

    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    // mid-processing progress shown
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Processing invoices…')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(toastMock.success).toHaveBeenCalled();
  });

  it('handles poll status fetch error (catch branch -> done phase)', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockRejectedValue(new Error('network down'));
    const { onSuccess } = renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    // The catch sets uploadError + phase='done' but never populates jobStatus, so
    // isSystemFailure is false and the component falls back to the "done" success
    // view (createdCount 0). We assert that the processing state is gone and the
    // terminal (done) footer + view are shown, confirming the catch branch ran.
    expect(screen.queryByText('Processing…')).not.toBeInTheDocument();
    expect(screen.getByText('Upload successful')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe('BulkInvoiceUploadDialog - completed with errors / detailed table', () => {
  it('shows failed rows table parsed from 6-column CSV (with status col)', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: true,
      created_invoice_count: 1,
      progress: { percent: 100, total: 3, succeeded: 1, failed: 1, skipped: 1 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({
      text: async () =>
        'Row,Invoice Number,Customer,Project,Status,Errors\n' +
        '2,INV-2,Acme,Proj X,failed,"Missing currency; Bad date"\n' +
        '3,INV-3,Beta,Proj Y,skipped,Already exists',
    });
    const { onSuccess } = renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    // flush loadErrorDetails microtasks (blob.text + parse)
    await flush();

    expect(screen.getByText(/Completed with errors/)).toBeInTheDocument();
    expect(screen.getByText('INV-2')).toBeInTheDocument();
    // skipped invoice surfaced in amber warning, not in table
    expect(screen.getByText(/already exist/)).toBeInTheDocument();
    expect(screen.getByText(/INV-3/)).toBeInTheDocument();
    // error split on ';' rendered as bullets
    expect(screen.getByText(/Missing currency/)).toBeInTheDocument();
    expect(screen.getByText(/Bad date/)).toBeInTheDocument();
    // has_errors true => onSuccess not called
    expect(onSuccess).not.toHaveBeenCalled();
    // Close + Try Again buttons (the Radix dialog also has a built-in sr-only
    // "Close" control, so there are two by accessible name).
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Close' }).length
    ).toBeGreaterThanOrEqual(1);
  });

  it('parses legacy 5-column CSV (no status column) and renders dashes for empty cells', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: true,
      created_invoice_count: 0,
      progress: { percent: 100, total: 1, succeeded: 0, failed: 1 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({
      text: async () => 'Row,Invoice,Customer,Project,Error\n5,,,,Something broke',
    });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    // Error cell renders as "• Something broke" in a single span.
    expect(screen.getByText(/Something broke/)).toBeInTheDocument();
    // empty invoice/customer/project rendered as em dashes
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('falls back to status.error_message when error payload is non-csv text', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'failed',
      has_errors: true,
      error_message: 'Backend exploded',
      progress: { percent: 100, total: 2, succeeded: 0, failed: 2 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({
      text: async () => '   ', // empty/whitespace -> rows [], message ''
    });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    // has_errors true but no failed rows -> showDetailedErrors true; uploadError shown in alert
    expect(screen.getByText('Backend exploded')).toBeInTheDocument();
  });

  it('parses JSON error payload via getErrorMessage', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: true,
      created_invoice_count: 0,
      progress: { percent: 100, total: 1, succeeded: 0, failed: 1 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({
      text: async () => JSON.stringify({ detail: 'Parsed json error' }),
    });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(screen.getByText('Parsed json error')).toBeInTheDocument();
  });

  it('non-json non-csv text payload used as raw message', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: true,
      created_invoice_count: 0,
      progress: { percent: 100, total: 1, succeeded: 0, failed: 1 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({
      text: async () => 'just a plain error line',
    });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(screen.getByText('just a plain error line')).toBeInTheDocument();
  });

  it('getBulkUploadErrors throws -> falls back to error_message', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'failed',
      has_errors: true,
      error_message: 'Catastrophic failure',
      progress: { percent: 100, total: 1, succeeded: 0, failed: 1 },
    });
    apiMock.getBulkUploadErrors.mockRejectedValue(new Error('boom'));
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(screen.getByText('Catastrophic failure')).toBeInTheDocument();
  });
});

describe('BulkInvoiceUploadDialog - completed with only skipped (success path)', () => {
  it('shows success view with skipped warning and fires onSuccess', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: false,
      created_invoice_count: 2,
      progress: { percent: 100, total: 3, succeeded: 2, failed: 0, skipped: 1 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({
      text: async () =>
        'Row,Invoice Number,Customer,Project,Status,Errors\n' +
        '4,INV-9,Gamma,Proj Z,skipped,Already exists',
    });
    const { onSuccess } = renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    expect(screen.getByText('Upload successful')).toBeInTheDocument();
    expect(screen.getByText(/already exist/)).toBeInTheDocument();
    expect(screen.getByText(/INV-9/)).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});

describe('BulkInvoiceUploadDialog - system failure & try again reset', () => {
  it('shows system failure view and Try Again resets to idle', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'failed',
      has_errors: false,
      error_message: 'A system error occurred',
      progress: { percent: 0, total: 0, succeeded: 0, failed: 0 },
    });
    // no error rows
    apiMock.getBulkUploadErrors.mockResolvedValue({ text: async () => '' });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    expect(screen.getByText('Upload failed')).toBeInTheDocument();
    expect(screen.getByText('A system error occurred')).toBeInTheDocument();

    const tryAgain = screen.getByRole('button', { name: 'Try Again' });
    fireEvent.click(tryAgain);
    await flush();
    // back to idle dropzone
    expect(screen.getByText(/Drop your CSV here/)).toBeInTheDocument();
  });

  it('system failure with no error_message uses default copy', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'failed',
      has_errors: false,
      progress: { percent: 0, total: 0, succeeded: 0, failed: 0 },
    });
    apiMock.getBulkUploadErrors.mockResolvedValue({ text: async () => '' });
    renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(
      screen.getByText('A system error occurred. Please try again.')
    ).toBeInTheDocument();
  });
});

describe('BulkInvoiceUploadDialog - close after done', () => {
  it('Done button on success closes the dialog', async () => {
    vi.useFakeTimers();
    apiMock.getBulkUploadStatus.mockResolvedValue({
      status: 'completed',
      has_errors: false,
      created_invoice_count: 1,
      progress: { percent: 100, total: 1, succeeded: 1, failed: 0, skipped: 0 },
    });
    const { onOpenChange } = renderDialog();
    await selectFile(makeFile({ size: 1024 }));
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
