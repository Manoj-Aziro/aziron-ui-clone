import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

// ─── Hoisted mock state/fns ──────────────────────────────────────────────────
const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  dispatch: vi.fn(),
  useParams: vi.fn(() => ({ projectId: 'p1' })),
  selectorState: { project: { currentProject: null, allProjects: [] } },
  getValidAccessToken: vi.fn(),
  getBackendBaseUrl: vi.fn(() => 'http://api.test'),
  deleteProjectDocument: vi.fn(),
  saveFileToStorage: vi.fn(),
  deleteFileFromStorage: vi.fn(),
  getFilesForProject: vi.fn(),
  updateFileRecord: vi.fn(),
  fetchProjectThunk: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => mocks.useParams(),
  Navigate: ({ to }) => <div data-testid="navigate-redirect">redirect:{to}</div>,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (sel) => sel(mocks.selectorState),
}));

vi.mock('sonner', () => ({ toast: mocks.toast }));

vi.mock('@/lib/apiClient', () => ({
  getValidAccessToken: (...a) => mocks.getValidAccessToken(...a),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: (...a) => mocks.getBackendBaseUrl(...a),
}));

vi.mock('@/lib/projectDocuments', () => ({
  deleteProjectDocument: (...a) => mocks.deleteProjectDocument(...a),
}));

vi.mock('@/lib/projectFileStorage', () => ({
  saveFileToStorage: (...a) => mocks.saveFileToStorage(...a),
  deleteFileFromStorage: (...a) => mocks.deleteFileFromStorage(...a),
  getFilesForProject: (...a) => mocks.getFilesForProject(...a),
  updateFileRecord: (...a) => mocks.updateFileRecord(...a),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchProject: (...a) => mocks.fetchProjectThunk(...a),
}));

// Light stubs for heavy child components so we can observe props/behavior.
vi.mock('@/components/invoice/DynamicMetadataViewer', () => ({
  default: ({ metadata, loading, editable, onMetadataChange }) => (
    <div data-testid="metadata-viewer">
      <span data-testid="mv-loading">{String(!!loading)}</span>
      <span data-testid="mv-editable">{String(!!editable)}</span>
      <span data-testid="mv-metadata">{JSON.stringify(metadata)}</span>
      <button
        type="button"
        data-testid="mv-change"
        onClick={() => onMetadataChange?.({ inline: 'edited' })}
      >
        inline-change
      </button>
    </div>
  ),
}));

vi.mock('@/components/invoice/MetadataKeyValueEditor', () => ({
  default: ({ value, onChange }) => (
    <div data-testid="kv-editor">
      <span data-testid="kv-value">{value}</span>
      <button
        type="button"
        data-testid="kv-change"
        onClick={() => onChange('{"form":"value"}')}
      >
        form-change
      </button>
    </div>
  ),
}));

vi.mock('@/components/invoice/ProjectDocumentPreviewViewer', () => ({
  ProjectDocumentPreviewViewer: ({ upload }) => (
    <div data-testid="preview-viewer">{upload?.fileName}</div>
  ),
}));

import InvoiceProjectUpload from '../InvoiceProjectUpload';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const PROJECT = { id: 'p1', name: 'Acme Project' };

function setSelectedProject(project = PROJECT) {
  mocks.selectorState = {
    project: { currentProject: project, allProjects: project ? [project] : [] },
  };
}

function makeFile(name = 'doc.pdf', size = 1000, type = 'application/pdf') {
  const blob = new Blob([new Uint8Array(size)], { type });
  const file = new File([blob], name, { type });
  return file;
}

function mockFetchOnce({ ok = true, status = 200, json = {} } = {}) {
  global.fetch.mockImplementationOnce(() =>
    Promise.resolve({
      ok,
      status,
      json: () => Promise.resolve(json),
    })
  );
}

// Select a document type in the custom Select component.
async function selectDocType(label = 'PO (Purchase Order)') {
  const trigger = screen.getByText('Select document type');
  fireEvent.click(trigger.closest('button') ?? trigger);
  const option = await screen.findByText(label);
  fireEvent.click(option);
}

beforeEach(() => {
  vi.clearAllMocks();
  setSelectedProject(PROJECT);
  mocks.useParams.mockReturnValue({ projectId: 'p1' });
  mocks.getValidAccessToken.mockResolvedValue('tok-123');
  mocks.getBackendBaseUrl.mockReturnValue('http://api.test');
  mocks.getFilesForProject.mockResolvedValue([]);
  mocks.saveFileToStorage.mockResolvedValue(undefined);
  mocks.deleteFileFromStorage.mockResolvedValue(undefined);
  mocks.updateFileRecord.mockResolvedValue(undefined);
  mocks.deleteProjectDocument.mockResolvedValue(undefined);
  mocks.fetchProjectThunk.mockReturnValue({ type: 'fetchProject' });
  global.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ─── Tests ───────────────────────────────────────────────────────────────────
describe('InvoiceProjectUpload', () => {
  it('redirects to /invoice-projects when projectId is empty', async () => {
    mocks.useParams.mockReturnValue({ projectId: '   ' });
    setSelectedProject(null);
    render(<InvoiceProjectUpload />);
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/invoice-projects', { replace: true })
    );
  });

  it('renders main UI once a project is available (no loading)', async () => {
    render(<InvoiceProjectUpload />);
    expect(await screen.findByRole('heading', { name: 'Upload document' })).toBeInTheDocument();
    expect(screen.getByText(/Back to Acme Project/)).toBeInTheDocument();
    // empty state on right panel
    expect(
      screen.getByText(/Select a document type, choose a file, and click Upload/)
    ).toBeInTheDocument();
  });

  it('fetches project via thunk when not present in store, then renders', async () => {
    setSelectedProject(null);
    // project absent from store -> component dispatches fetchProject().unwrap()
    const unwrap = vi.fn().mockResolvedValue(PROJECT);
    mocks.dispatch.mockReturnValue({ unwrap });
    render(<InvoiceProjectUpload />);
    await waitFor(() => expect(mocks.fetchProjectThunk).toHaveBeenCalledWith('p1'));
    expect(unwrap).toHaveBeenCalled();
  });

  it('navigates away when fetchProject fails (catch branch)', async () => {
    setSelectedProject(null);
    const unwrap = vi.fn().mockRejectedValue(new Error('boom'));
    mocks.dispatch.mockReturnValue({ unwrap });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<InvoiceProjectUpload />);
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/invoice-projects', { replace: true })
    );
    errSpy.mockRestore();
  });

  it('renders Navigate redirect when project not loading and not found', async () => {
    // project missing AND fetch resolves but store still has no project, and
    // dispatch unwrap resolves so loading clears with project still null.
    setSelectedProject(null);
    const unwrap = vi.fn().mockResolvedValue(undefined);
    mocks.dispatch.mockReturnValue({ unwrap });
    render(<InvoiceProjectUpload />);
    expect(await screen.findByTestId('navigate-redirect')).toHaveTextContent(
      'redirect:/invoice-projects'
    );
  });

  it('shows file-too-large error and clears staged file', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();

    const bigFile = makeFile('huge.pdf', 26 * 1024 * 1024);
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [bigFile] } });

    expect(await screen.findByRole('alert')).toHaveTextContent(/exceeds the 25 MB limit/);
  });

  it('validation: requires type then file before commit', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });

    // Upload button disabled without type+file; exercise validation by calling
    // commit indirectly through selecting type only then clearing.
    await selectDocType();
    // No file chosen yet -> Upload button disabled. Stage a file then clear it
    // to ensure handleFileChange null path runs.
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [makeFile('a.pdf', 10)] } });
    expect(await screen.findByText('a.pdf')).toBeInTheDocument();

    // Clear the staged file via the X button
    fireEvent.click(screen.getByLabelText('Clear selected file'));
    await waitFor(() => expect(screen.queryByText('a.pdf')).not.toBeInTheDocument());
  });

  it('commits an upload, posts to backend, shows success toast and progress', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();

    const file = makeFile('invoice.pdf', 500);
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByText('invoice.pdf');

    // backend POST returns a created doc id
    mockFetchOnce({ ok: true, json: { data: { id: 'srv-1' } } });

    const uploadBtn = screen.getByRole('button', { name: /Upload$/ });
    fireEvent.click(uploadBtn);

    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(
        expect.stringContaining('submitted for extraction')
      )
    );
    expect(mocks.saveFileToStorage).toHaveBeenCalled();
    expect(mocks.updateFileRecord).toHaveBeenCalledWith(
      expect.stringMatching(/^up-/),
      expect.objectContaining({ savedDocId: 'srv-1', extractionStatus: 'pending' })
    );
    // The preview viewer is now showing the uploaded file
    expect(screen.getAllByTestId('preview-viewer')[0]).toHaveTextContent('invoice.pdf');
  });

  it('handles backend upload failure (non-ok) with error toast', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [makeFile('bad.pdf', 100)] } });
    await screen.findByText('bad.pdf');

    mockFetchOnce({ ok: false, status: 500, json: { error: 'server exploded' } });

    fireEvent.click(screen.getByRole('button', { name: /Upload$/ }));

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith(expect.stringContaining('server exploded'))
    );
    // Upload error rendered in right panel
    expect(await screen.findByText('Upload failed')).toBeInTheDocument();
  });

  it('falls back to afterStage when IndexedDB save rejects', async () => {
    mocks.saveFileToStorage.mockRejectedValue(new Error('idb fail'));
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [makeFile('c.pdf', 100)] } });
    await screen.findByText('c.pdf');

    mockFetchOnce({ ok: true, json: { data: { id: 'srv-c' } } });
    fireEvent.click(screen.getByRole('button', { name: /Upload$/ }));

    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(
        expect.stringContaining('submitted for extraction')
      )
    );
  });

  it('rehydrates uploads from IndexedDB on mount', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r1',
        blob: new Blob(['x']),
        fileName: 'restored.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r1',
        extractionStatus: 'pending',
      },
    ]);
    render(<InvoiceProjectUpload />);
    expect((await screen.findAllByText('restored.pdf')).length).toBeGreaterThan(0);
  });

  it('opens discard dialog when there are pending uploads on Cancel', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r2',
        blob: new Blob(['x']),
        fileName: 'pend.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r2',
        extractionStatus: 'pending',
      },
    ]);
    // Prevent the poll fetch from changing status during this test.
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectUpload />);
    await screen.findAllByText('pend.pdf');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Discard unsaved documents?')).toBeInTheDocument();

    // "Leave anyway" navigates to project page
    fireEvent.click(screen.getByRole('button', { name: 'Leave anyway' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-projects/p1');
  });

  it('Cancel navigates directly when no pending uploads', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-projects/p1');
  });

  it('Back button navigates to project detail', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    fireEvent.click(screen.getByText(/Back to Acme Project/).closest('button'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-projects/p1');
  });

  it('polls extraction status and transitions to completed, then auto-confirms', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r3',
        blob: new Blob(['x']),
        fileName: 'poll.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r3',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    // poll GET -> completed; then auto-confirm POST -> ok
    global.fetch = vi.fn((url) => {
      if (String(url).endsWith('/confirm')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: {
              extraction_status: 'completed',
              extracted_metadata: { vendor: 'Acme' },
              version: 2,
              file_size: 42,
              mime_type: 'application/pdf',
            },
          }),
      });
    });

    render(<InvoiceProjectUpload />);
    // flush the rehydrate promise + effects
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    // advance interval to trigger poll
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    vi.useRealTimers();

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/confirm'),
        expect.objectContaining({ method: 'POST' })
      )
    );
  });

  it('renders extracted metadata and supports edit mode + JSON editor + save', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r4',
        blob: new Blob(['x']),
        fileName: 'done.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r4',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    global.fetch = vi.fn((url) => {
      if (String(url).endsWith('/confirm')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: { extraction_status: 'completed', extracted_metadata: { a: 1 } },
          }),
      });
    });
    render(<InvoiceProjectUpload />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    // The completed metadata viewer should be visible
    const viewer = await screen.findByTestId('metadata-viewer');
    expect(viewer).toBeInTheDocument();
    expect(screen.getByTestId('mv-loading')).toHaveTextContent('false');

    // Enter edit mode
    fireEvent.click(screen.getByRole('button', { name: 'Edit / add details' }));
    expect(screen.getByTestId('kv-editor')).toBeInTheDocument();

    // Switch to JSON view
    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
    const textarea = document.querySelector('textarea');
    expect(textarea).toBeInTheDocument();

    // Edit JSON content -> enables Save changes
    fireEvent.change(textarea, { target: { value: '{"edited":true}' } });
    const saveBtn = await screen.findByRole('button', { name: /Save changes/ });

    mockFetchOnce({ ok: true, json: {} });
    fireEvent.click(saveBtn);
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Changes saved.')
    );
  });

  it('handleSaveEdits shows error toast on invalid JSON', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r5',
        blob: new Blob(['x']),
        fileName: 'json.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r5',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    global.fetch = vi.fn((url) => {
      if (String(url).endsWith('/confirm')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ data: { extraction_status: 'completed', extracted_metadata: {} } }),
      });
    });
    render(<InvoiceProjectUpload />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    await screen.findByTestId('metadata-viewer');
    fireEvent.click(screen.getByRole('button', { name: 'Edit / add details' }));
    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
    const textarea = document.querySelector('textarea');
    fireEvent.change(textarea, { target: { value: 'not json{' } });
    fireEvent.click(await screen.findByRole('button', { name: /Save changes/ }));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith(
        'Invalid JSON — please fix the metadata before saving.'
      )
    );
  });

  it('retries extraction when status is failed', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r6',
        blob: new Blob(['x']),
        fileName: 'fail.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r6',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    let polled = false;
    global.fetch = vi.fn((url) => {
      if (String(url).endsWith('/retry')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      // first poll returns failed
      polled = true;
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ data: { extraction_status: 'failed', extracted_metadata: {} } }),
      });
    });
    render(<InvoiceProjectUpload />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    expect(polled).toBe(true);
    const retryBtn = await screen.findByRole('button', { name: /Retry extraction/ });
    fireEvent.click(retryBtn);
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/retry'),
        expect.objectContaining({ method: 'POST' })
      )
    );
  });

  it('removeAt deletes a saved doc and shows removed toast', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r7',
        blob: new Blob(['x']),
        fileName: 'rm.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r7',
        extractionStatus: 'completed',
      },
    ]);
    // No pending status -> no polling. Auto-confirm POST ok.
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectUpload />);
    await screen.findAllByText('rm.pdf');

    fireEvent.click(screen.getByRole('button', { name: /Remove this file/ }));
    await waitFor(() => expect(mocks.deleteProjectDocument).toHaveBeenCalledWith('p1', 'srv-r7'));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(expect.stringContaining('removed'))
    );
  });

  it('removeAt shows error toast when delete fails', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r8',
        blob: new Blob(['x']),
        fileName: 'rmf.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r8',
        extractionStatus: 'completed',
      },
    ]);
    mocks.deleteProjectDocument.mockRejectedValue(new Error('nope'));
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectUpload />);
    await screen.findAllByText('rmf.pdf');
    fireEvent.click(screen.getByRole('button', { name: /Remove this file/ }));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith(expect.stringContaining('Remove failed'))
    );
  });

  it('handleDeleteDocument deletes a completed doc via list trash button', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r9',
        blob: new Blob(['x']),
        fileName: 'del.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r9',
        extractionStatus: 'completed',
      },
    ]);
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectUpload />);
    await screen.findAllByText('del.pdf');

    // The right-panel document list shows a trash button for completed+saved docs.
    // It is the document-info section's parent container.
    const list = screen.getByText('Document information').parentElement;
    const trashBtns = within(list).getAllByRole('button');
    // Click the inline delete button (stopPropagation path)
    fireEvent.click(trashBtns[trashBtns.length - 1]);
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(expect.stringContaining('deleted'))
    );
  });

  it('Done button navigates when all uploads done & confirmed', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'r10',
        blob: new Blob(['x']),
        fileName: 'fin.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-r10',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    global.fetch = vi.fn((url) => {
      if (String(url).endsWith('/confirm')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ data: { extraction_status: 'completed', extracted_metadata: {} } }),
      });
    });
    render(<InvoiceProjectUpload />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    const doneBtn = await screen.findByRole('button', { name: /Done/ });
    await waitFor(() => expect(doneBtn).not.toBeDisabled());
    fireEvent.click(doneBtn);
    expect(mocks.toast.success).toHaveBeenCalledWith('All documents saved to this project.');
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-projects/p1', { replace: true });
  });

  it('navigates between multiple uploads with Previous/Next', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'm1',
        blob: new Blob(['x']),
        fileName: 'one.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-m1',
        extractionStatus: 'completed',
      },
      {
        id: 'm2',
        blob: new Blob(['x']),
        fileName: 'two.pdf',
        fileType: 'application/pdf',
        documentType: 'MSA',
        savedDocId: 'srv-m2',
        extractionStatus: 'completed',
      },
    ]);
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectUpload />);
    await screen.findAllByText('one.pdf');

    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('2 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('1 of 2')).toBeInTheDocument();

    // Click a document card in the right list to set active index.
    // two.pdf appears in the list; clicking it selects it.
    const twoEls = screen.getAllByText('two.pdf');
    fireEvent.click(twoEls[twoEls.length - 1]);
    expect(await screen.findByText('2 of 2')).toBeInTheDocument();
  });

  it('inline metadata change from viewer updates editMetadataMap (live metadata)', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'i1',
        blob: new Blob(['x']),
        fileName: 'inline.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-i1',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    global.fetch = vi.fn((url) => {
      if (String(url).endsWith('/confirm')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: { extraction_status: 'completed', extracted_metadata: { x: 1 } },
          }),
      });
    });
    render(<InvoiceProjectUpload />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    await screen.findByTestId('metadata-viewer');
    // Enter edit mode so the viewer is editable, then trigger inline change.
    fireEvent.click(screen.getByRole('button', { name: 'Edit / add details' }));
    fireEvent.click(screen.getByTestId('mv-change'));
    // Switch to form view and use the KV editor change as well.
    fireEvent.click(screen.getByTestId('kv-change'));
    // Save button becomes available because editMetadataMap is now defined.
    expect(await screen.findByRole('button', { name: /Save changes/ })).toBeInTheDocument();
  });

  it('add-more-files toggle shows after a fresh upload sets showAddSlot=false', async () => {
    // Commit a brand-new upload -> showAddSlot becomes false, exposing the
    // "Add more files" button in the preview header.
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [makeFile('fresh.pdf', 100)] } });
    await screen.findByText('fresh.pdf');

    mockFetchOnce({ ok: true, json: { data: { id: 'srv-fresh' } } });
    fireEvent.click(screen.getByRole('button', { name: /Upload$/ }));

    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(
        expect.stringContaining('submitted for extraction')
      )
    );

    // Staging slot is now hidden; "Add more files" button toggles it back.
    const addBtn = await screen.findByRole('button', { name: /Add more files/ });
    fireEvent.click(addBtn);
    expect(await screen.findByText('Document type')).toBeInTheDocument();
  });
});

describe('UploadProgressBar / ExtractionStatusBadge (via component states)', () => {
  it('shows Failed badge for failed extraction in the list', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 'b1',
        blob: new Blob(['x']),
        fileName: 'bad.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-b1',
        extractionStatus: 'pending',
      },
    ]);
    vi.useFakeTimers();
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ data: { extraction_status: 'failed', extracted_metadata: {} } }),
      })
    );
    render(<InvoiceProjectUpload />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    expect(await screen.findByText('Failed')).toBeInTheDocument();
    // Progress bar Complete label present (failed shows full bar)
    expect(screen.getByText('Complete')).toBeInTheDocument();
  });

  it('blocks removing a file that is still uploading (savingIds guard)', async () => {
    // Keep the backend POST pending forever so savingIds keeps the id while we
    // attempt to remove it.
    let resolvePost;
    global.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolvePost = () =>
            resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: { id: 's' } }) });
        })
    );

    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [makeFile('slow.pdf', 100)] } });
    await screen.findByText('slow.pdf');

    fireEvent.click(screen.getByRole('button', { name: /Upload$/ }));

    // While saving, the remove button reads "Uploading..."; clicking it is a no-op
    const removeBtn = await screen.findByRole('button', { name: /Uploading\.\.\./ });
    fireEvent.click(removeBtn);
    // deleteProjectDocument must NOT have been called for an unsaved/saving file
    expect(mocks.deleteProjectDocument).not.toHaveBeenCalled();

    // cleanup: resolve the pending POST
    await act(async () => {
      resolvePost?.();
      await Promise.resolve();
    });
  });

  it('discard dialog uses singular text for exactly one pending document', async () => {
    mocks.getFilesForProject.mockResolvedValue([
      {
        id: 's1',
        blob: new Blob(['x']),
        fileName: 'single.pdf',
        fileType: 'application/pdf',
        documentType: 'PO',
        savedDocId: 'srv-s1',
        extractionStatus: 'pending',
      },
    ]);
    // Poll fetch fails so status stays pending (one pending doc).
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectUpload />);
    await screen.findAllByText('single.pdf');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByText('Discard unsaved documents?');
    expect(dialog).toBeInTheDocument();
    // singular "1 document" (no trailing s) appears in the description
    expect(screen.getByText(/1 document still/)).toBeInTheDocument();

    // "Stay and review" closes the dialog
    fireEvent.click(screen.getByRole('button', { name: 'Stay and review' }));
    await waitFor(() =>
      expect(screen.queryByText('Discard unsaved documents?')).not.toBeInTheDocument()
    );
  });

  it('changing the staged file then selecting a smaller valid file keeps it staged', async () => {
    render(<InvoiceProjectUpload />);
    await screen.findByRole('heading', { name: 'Upload document' });
    await selectDocType();
    const input = document.querySelector('input[type="file"]');

    // First select a too-large file (error branch), then a valid one.
    fireEvent.change(input, { target: { files: [makeFile('big.pdf', 26 * 1024 * 1024)] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/exceeds the 25 MB limit/);

    fireEvent.change(input, { target: { files: [makeFile('ok.pdf', 50)] } });
    expect(await screen.findByText('ok.pdf')).toBeInTheDocument();
    // error cleared
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
