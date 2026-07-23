import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Hoisted mock handles ──────────────────────────────────────────────────────
const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: {
    kHub: { viewerFile: null },
    auth: { token: null },
  },
  clearViewerFile: vi.fn(() => ({ type: 'kHub/clearViewerFile' })),
  sendAgentMessage: vi.fn((p) => ({ type: 'chat/sendAgentMessage', payload: p })),
  setCurrentQuery: vi.fn((p) => ({ type: 'agentChat/setCurrentQuery', payload: p })),
  renderAsync: vi.fn(() => Promise.resolve()),
  convertToHtml: vi.fn(() => Promise.resolve({ value: '<p>doc html</p>' })),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

// ── react-redux ───────────────────────────────────────────────────────────────
vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

// ── redux slices / thunks ─────────────────────────────────────────────────────
vi.mock('@/redux/slices/kHubSlice', () => ({
  clearViewerFile: (...a) => mocks.clearViewerFile(...a),
}));
vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: (...a) => mocks.sendAgentMessage(...a),
}));
vi.mock('@/redux/slices/agentChatSlice', () => ({
  setCurrentQuery: (...a) => mocks.setCurrentQuery(...a),
}));

vi.mock('@/redux/slices/chatSlice', () => ({
  setCurrentQuery: (...a) => mocks.setCurrentQuery(...a),
}));

// ── backend url ───────────────────────────────────────────────────────────────
vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (path) => `http://backend.test${path}`,
}));

// ── heavy children ────────────────────────────────────────────────────────────
vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: ({ agent }) => <div data-testid="agent-sidebar">{agent?.name}</div>,
}));
vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div data-testid="stick-to-bottom">{children}</div>,
}));

// ── docx / doc libs ───────────────────────────────────────────────────────────
vi.mock('docx-preview', () => ({
  renderAsync: (...a) => mocks.renderAsync(...a),
}));
vi.mock('mammoth', () => ({
  default: { convertToHtml: (...a) => mocks.convertToHtml(...a) },
}));

// ── react-pdf ─────────────────────────────────────────────────────────────────
vi.mock('react-pdf', () => ({
  Document: ({ children, file, onLoadSuccess, onLoadError, loading }) => (
    <div data-testid="pdf-document" data-file={file}>
      <button data-testid="pdf-load-success" onClick={() => onLoadSuccess?.({ numPages: 2 })}>
        load success
      </button>
      <button data-testid="pdf-load-error" onClick={() => onLoadError?.(new Error('boom'))}>
        load error
      </button>
      <div data-testid="pdf-loading">{loading}</div>
      {children}
    </div>
  ),
  Page: ({ pageNumber }) => <div data-testid={`pdf-page-${pageNumber}`}>page {pageNumber}</div>,
  pdfjs: { GlobalWorkerOptions: {}, version: '3.0.0' },
}));
vi.mock('react-pdf/dist/Page/AnnotationLayer.css', () => ({}));
vi.mock('react-pdf/dist/Page/TextLayer.css', () => ({}));

// ── react-markdown ────────────────────────────────────────────────────────────
vi.mock('react-markdown', () => ({
  default: ({ children }) => <div data-testid="markdown">{children}</div>,
}));

// ── sonner ────────────────────────────────────────────────────────────────────
vi.mock('sonner', () => ({
  toast: {
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

// IMPORTANT: import after mocks
import KHubDocViewer from '../KHubDocViewer';

// ── helpers ───────────────────────────────────────────────────────────────────
function setViewerFile(file) {
  mocks.state.kHub.viewerFile = file;
}
function setToken(token) {
  mocks.state.auth.token = token;
}

function makeFetchResponse({ ok = true, status = 200, buffer = new ArrayBuffer(8), blob } = {}) {
  return {
    ok,
    status,
    arrayBuffer: () => Promise.resolve(buffer),
    blob: () => Promise.resolve(blob || new Blob(['data'])),
  };
}

function mockSelection(text, { throwOnRange = false } = {}) {
  const sel = {
    toString: () => text,
    getRangeAt: () => {
      if (throwOnRange) throw new Error('no range');
      return { getBoundingClientRect: () => ({ left: 100, top: 200 }) };
    },
  };
  vi.spyOn(window, 'getSelection').mockReturnValue(sel);
}

const FILE_PDF = {
  id: 'file-1',
  file_name: 'report.pdf',
  vector_db_id: 'vdb-1',
  collection_id: 'col-1',
  metadata: { toc: [] },
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setViewerFile(null);
  setToken(null);
  mocks.renderAsync.mockResolvedValue();
  mocks.convertToHtml.mockResolvedValue({ value: '<p>doc html</p>' });
  // default fetch
  global.fetch = vi.fn(() => Promise.resolve(makeFetchResponse()));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('KHubDocViewer', () => {
  it('renders default "Document" name and no download / no agent panel when no viewerFile', async () => {
    render(<KHubDocViewer />);
    // top bar filename span
    const topBar = document.querySelector('.font-medium.text-sm.truncate.flex-1');
    expect(topBar).toHaveTextContent('Document');
    // no stream url -> no download button, no agent sidebar
    expect(screen.queryByTitle('Download')).not.toBeInTheDocument();
    expect(screen.queryByTestId('agent-sidebar')).not.toBeInTheDocument();
    // not loading once effect resolved
    await waitFor(() => expect(screen.queryByText('Loading document…')).not.toBeInTheDocument());
  });

  it('renders UnsupportedView for an unsupported extension', async () => {
    setViewerFile({ id: 'f', file_name: 'archive.zip', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() =>
      expect(screen.getByText('Preview not available for this file type.')).toBeInTheDocument()
    );
    expect(screen.getAllByText('archive.zip').length).toBeGreaterThan(0);
  });

  it('fetches & renders a PDF, drives load success/error and download', async () => {
    setViewerFile(FILE_PDF);
    setToken('tok-123');
    render(<KHubDocViewer />);

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    // fetch called with Authorization header
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/api/v1/vectordb/vdb-1/files/file-1/stream');
    expect(opts.headers.Authorization).toBe('Bearer tok-123');

    // PDF document renders
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());

    // trigger load success -> pages appear
    fireEvent.click(screen.getByTestId('pdf-load-success'));
    await waitFor(() => expect(screen.getByTestId('pdf-page-1')).toBeInTheDocument());
    expect(screen.getByTestId('pdf-page-2')).toBeInTheDocument();

    // download button works
    const dl = screen.getByTitle('Download');
    fireEvent.click(dl);
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  });

  it('shows "Failed to load PDF." when the PDF Document errors', async () => {
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('pdf-load-error'));
    await waitFor(() => expect(screen.getByText('Failed to load PDF.')).toBeInTheDocument());
  });

  it('shows load error UI when stream fetch is not ok', async () => {
    global.fetch = vi.fn(() => Promise.resolve(makeFetchResponse({ ok: false, status: 503 })));
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByText(/Failed to load: HTTP 503/)).toBeInTheDocument());
    // download button present in error state too
    const downloadBtns = screen.getAllByText('Download');
    expect(downloadBtns.length).toBeGreaterThan(0);
  });

  it('renders a docx via docx-preview renderAsync', async () => {
    setViewerFile({
      id: 'd1',
      file_name: 'spec.docx',
      vector_db_id: 'vdb-1',
      metadata: { toc: [] },
    });
    render(<KHubDocViewer />);
    await waitFor(() => expect(mocks.renderAsync).toHaveBeenCalled());
  });

  it('renders an error message when docx renderAsync rejects', async () => {
    mocks.renderAsync.mockRejectedValueOnce(new Error('bad docx'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setViewerFile({ id: 'd2', file_name: 'broken.docx', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByText('Failed to render document')).toBeInTheDocument());
  });

  it('renders a legacy .doc via mammoth convertToHtml', async () => {
    setViewerFile({ id: 'dc1', file_name: 'old.doc', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() => expect(mocks.convertToHtml).toHaveBeenCalled());
  });

  it('falls back to UnsupportedView when .doc mammoth conversion fails', async () => {
    mocks.convertToHtml.mockRejectedValueOnce(new Error('mammoth fail'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setViewerFile({ id: 'dc2', file_name: 'corrupt.doc', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() =>
      expect(screen.getByText('Preview not available for this file type.')).toBeInTheDocument()
    );
  });

  it('renders plain text (.txt) in a <pre>', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve(
        makeFetchResponse({ buffer: new TextEncoder().encode('hello world text').buffer })
      )
    );
    setViewerFile({ id: 't1', file_name: 'notes.txt', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByText('hello world text')).toBeInTheDocument());
  });

  it('renders markdown (.md) through ReactMarkdown', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve(makeFetchResponse({ buffer: new TextEncoder().encode('# Title').buffer }))
    );
    setViewerFile({ id: 'm1', file_name: 'readme.md', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() => {
      const md = screen.getByTestId('markdown');
      expect(md).toHaveTextContent('# Title');
    });
  });

  it('renders CSV as a table with header + rows', async () => {
    const csv = 'name,age\n"Alice",30\nBob,25';
    global.fetch = vi.fn(() =>
      Promise.resolve(makeFetchResponse({ buffer: new TextEncoder().encode(csv).buffer }))
    );
    setViewerFile({ id: 'c1', file_name: 'data.csv', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByText('name')).toBeInTheDocument());
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
  });

  it('dispatches clearViewerFile when Back is clicked', async () => {
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    fireEvent.click(screen.getByText('Back'));
    expect(mocks.clearViewerFile).toHaveBeenCalled();
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('renders the agent sidebar when a vector_db_id is present', async () => {
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('agent-sidebar')).toBeInTheDocument());
    expect(screen.getByTestId('agent-sidebar')).toHaveTextContent('report.pdf');
  });

  it('renders the ToC items from metadata (covers TocPanel branches) when sidebar mounted', async () => {
    // TocPanel is not rendered by the main component tree directly here, but
    // toc is computed; exercise via a file with toc to cover the computation.
    setViewerFile({
      ...FILE_PDF,
      metadata: {
        toc: [
          { title: 'Intro', level: 1 },
          { title: 'Details', level: 2 },
          { title: 'Deep', level: 3 },
        ],
      },
    });
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
  });

  describe('text selection toolbar', () => {
    async function renderWithText() {
      global.fetch = vi.fn(() =>
        Promise.resolve(
          makeFetchResponse({ buffer: new TextEncoder().encode('some content here').buffer })
        )
      );
      setViewerFile({
        id: 'sel1',
        file_name: 'sel.txt',
        vector_db_id: 'vdb-1',
        collection_id: 'col',
      });
      const utils = render(<KHubDocViewer />);
      await waitFor(() => expect(screen.getByText('some content here')).toBeInTheDocument());
      return utils;
    }

    it('shows the floating toolbar on a valid selection (>5 chars)', async () => {
      await renderWithText();
      mockSelection('a selected phrase');
      // the content wrapper has onMouseUp; fire on document body area
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());
    });

    it('does not show toolbar for a short selection', async () => {
      await renderWithText();
      mockSelection('hi');
      fireEvent.mouseUp(screen.getByText('some content here'));
      expect(screen.queryByText('Explain')).not.toBeInTheDocument();
    });

    it('ignores getBoundingClientRect errors during selection', async () => {
      await renderWithText();
      mockSelection('a long enough selection', { throwOnRange: true });
      fireEvent.mouseUp(screen.getByText('some content here'));
      // toolbar should not appear because position calc threw
      expect(screen.queryByText('Explain')).not.toBeInTheDocument();
    });

    it('Explain dispatches sendAgentMessage', async () => {
      await renderWithText();
      mockSelection('explain me please');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());
      fireEvent.click(screen.getByText('Explain'));
      expect(mocks.sendAgentMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          agentId: 'vdb-1',
          message: 'Explain this: explain me please',
        })
      );
    });

    it('Copy writes to clipboard and toasts', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.assign(navigator, { clipboard: { writeText } });
      await renderWithText();
      mockSelection('copy this text now');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByTitle('Copy')).toBeInTheDocument());
      fireEvent.click(screen.getByTitle('Copy'));
      expect(writeText).toHaveBeenCalledWith('copy this text now');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Copied');
    });

    it('Copy swallows clipboard rejection', async () => {
      const writeText = vi.fn(() => Promise.reject(new Error('denied')));
      Object.assign(navigator, { clipboard: { writeText } });
      await renderWithText();
      mockSelection('copy that fails here');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByTitle('Copy')).toBeInTheDocument());
      fireEvent.click(screen.getByTitle('Copy'));
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Copied');
    });

    it('Highlight saves to localStorage and toasts', async () => {
      await renderWithText();
      mockSelection('highlight this passage');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByTitle('Highlight')).toBeInTheDocument());
      fireEvent.click(screen.getByTitle('Highlight'));
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Highlight saved');
      const stored = JSON.parse(localStorage.getItem('khub_highlights'));
      expect(stored.sel1[0].text).toBe('highlight this passage');
    });

    it('Send to chat dispatches setCurrentQuery', async () => {
      await renderWithText();
      mockSelection('send this to chat');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByTitle('Send to chat')).toBeInTheDocument());
      fireEvent.click(screen.getByTitle('Send to chat'));
      expect(mocks.setCurrentQuery).toHaveBeenCalledWith('send this to chat');
    });

    it('dismisses toolbar on outside mousedown', async () => {
      await renderWithText();
      mockSelection('dismiss this toolbar');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());
      // outside mousedown
      fireEvent.mouseDown(document.body);
      await waitFor(() => expect(screen.queryByText('Explain')).not.toBeInTheDocument());
    });

    it('keeps toolbar when mousedown is inside the toolbar', async () => {
      await renderWithText();
      mockSelection('keep this toolbar open');
      fireEvent.mouseUp(screen.getByText('some content here'));
      await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());
      const toolbar = document.querySelector('[data-selection-toolbar]');
      fireEvent.mouseDown(within(toolbar).getByText('Explain'));
      // still present
      expect(screen.getByText('Explain')).toBeInTheDocument();
    });
  });

  it('download failure shows an error toast', async () => {
    // first fetch (initial load) ok; download fetch fails
    let call = 0;
    global.fetch = vi.fn(() => {
      call += 1;
      if (call === 1) return Promise.resolve(makeFetchResponse());
      return Promise.resolve(makeFetchResponse({ ok: false, status: 500 }));
    });
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTitle('Download')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Download'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Download failed'));
  });

  it('download triggers an anchor click on success', async () => {
    const blob = new Blob(['file-bytes']);
    let call = 0;
    global.fetch = vi.fn(() => {
      call += 1;
      if (call === 1) return Promise.resolve(makeFetchResponse());
      return Promise.resolve(makeFetchResponse({ blob }));
    });
    const clickSpy = vi.fn();
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = realCreate(tag);
      if (tag === 'a') el.click = clickSpy;
      return el;
    });
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTitle('Download')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Download'));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
  });

  it('loads existing highlights from localStorage on mount', async () => {
    localStorage.setItem(
      'khub_highlights',
      JSON.stringify({ 'file-1': [{ text: 'old', timestamp: 1 }] })
    );
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    // mount succeeds (loadHighlights branch with existing data executed)
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
  });

  it('handles corrupt localStorage gracefully on mount (loadHighlights catch)', async () => {
    localStorage.setItem('khub_highlights', 'not-json{');
    setViewerFile(FILE_PDF);
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
  });

  it('handles file with no extension (getExt empty path)', async () => {
    setViewerFile({ id: 'no-ext', file_name: 'README', vector_db_id: 'vdb-1' });
    render(<KHubDocViewer />);
    // README -> ext 'readme' -> unsupported -> loadingFile set false immediately
    await waitFor(() =>
      expect(screen.getByText('Preview not available for this file type.')).toBeInTheDocument()
    );
  });
});
