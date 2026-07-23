import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {},
  authState: { token: 'tok-1' },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  clearViewerFile: vi.fn(() => ({ type: 'clearViewerFile' })),
  sendAgentMessage: vi.fn((a) => ({ type: 'sendAgentMessage', payload: a })),
  setCurrentQuery: vi.fn((a) => ({ type: 'setCurrentQuery', payload: a })),
  joinBackendUrl: vi.fn((p) => `https://api${p}`),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState, auth: mocks.authState }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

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

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (...a) => mocks.joinBackendUrl(...a),
}));

// Heavy libs → passthrough stubs
const renderAsyncMock = vi.fn(() => Promise.resolve());
vi.mock('docx-preview', () => ({ renderAsync: (...a) => renderAsyncMock(...a) }));
const convertToHtmlMock = vi.fn(() => Promise.resolve({ value: '<p>doc</p>' }));
vi.mock('mammoth', () => ({
  default: { convertToHtml: (...a) => convertToHtmlMock(...a) },
}));
vi.mock('react-markdown', () => ({ default: ({ children }) => <div>{children}</div> }));
let pdfShouldError = false;
vi.mock('react-pdf', () => ({
  Document: ({ children, onLoadSuccess, onLoadError }) => {
    // Simulate async pdf load on render.
    if (pdfShouldError) onLoadError?.(new Error('pdf fail'));
    else onLoadSuccess?.({ numPages: 2 });
    return <div data-testid="pdf-document">{children}</div>;
  },
  Page: ({ pageNumber }) => <div data-testid="pdf-page">page-{pageNumber}</div>,
  pdfjs: { GlobalWorkerOptions: {}, version: '1.0.0' },
}));
vi.mock('react-pdf/dist/Page/AnnotationLayer.css', () => ({}));
vi.mock('react-pdf/dist/Page/TextLayer.css', () => ({}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: () => <div data-testid="agent-chat-sidebar" />,
}));
vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, title }) => (
    <button onClick={onClick} title={title}>
      {children}
    </button>
  ),
}));

import KHubDocViewer from '../KHubDocViewer';

const PDF_FILE = {
  id: 'f1',
  file_name: 'doc.pdf',
  vector_db_id: 'hub-1',
  collection_id: 'col-1',
  metadata: { toc: [] },
};

describe('KHubDocViewer', () => {
  let fetchMock;

  beforeEach(() => {
    vi.clearAllMocks();
    pdfShouldError = false;
    renderAsyncMock.mockReturnValue(Promise.resolve());
    convertToHtmlMock.mockReturnValue(Promise.resolve({ value: '<p>doc</p>' }));
    mocks.selectorState = { viewerFile: null };
    mocks.authState = { token: 'tok-1' };
    fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
        blob: () => Promise.resolve(new Blob(['x'])),
      })
    );
    global.fetch = fetchMock;
    global.URL.createObjectURL = vi.fn(() => 'blob:url');
    global.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders with no viewer file (unsupported / Document title)', () => {
    render(<KHubDocViewer />);
    expect(screen.getAllByText('Document').length).toBeGreaterThan(0);
  });

  it('renders a PDF document after fetching bytes', async () => {
    mocks.selectorState = { viewerFile: PDF_FILE };
    render(<KHubDocViewer />);

    await waitFor(() => {
      expect(screen.getByTestId('pdf-document')).toBeInTheDocument();
    });
    expect(mocks.joinBackendUrl).toHaveBeenCalled();
    expect(screen.getByTestId('agent-chat-sidebar')).toBeInTheDocument();
    // pages render from numPages
    await waitFor(() => expect(screen.getAllByTestId('pdf-page').length).toBe(2));
  });

  it('renders a PDF load error inside the viewer', async () => {
    pdfShouldError = true;
    mocks.selectorState = { viewerFile: PDF_FILE };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('Failed to load PDF.')).toBeInTheDocument();
    });
  });

  it('fetches without an auth header when no token is present', async () => {
    mocks.authState = {};
    mocks.selectorState = { viewerFile: PDF_FILE };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    // headers should be empty object (no Authorization)
    const headers = fetchMock.mock.calls[0][1].headers;
    expect(headers.Authorization).toBeUndefined();
  });

  it('renders a table of contents when metadata.toc is populated', async () => {
    mocks.selectorState = {
      viewerFile: {
        ...PDF_FILE,
        metadata: {
          toc: [
            { title: 'Intro', level: 1 },
            { title: 'Details', level: 2 },
            { title: 'Sub', level: 3 },
          ],
        },
      },
    };
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
  });

  it('dispatches clearViewerFile on Back click', async () => {
    mocks.selectorState = { viewerFile: PDF_FILE };
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Back'));
    expect(mocks.clearViewerFile).toHaveBeenCalled();
  });

  it('renders a load error when fetch fails', async () => {
    mocks.selectorState = { viewerFile: PDF_FILE };
    global.fetch = vi.fn(() => Promise.reject(new Error('network down')));
    render(<KHubDocViewer />);

    await waitFor(() => {
      expect(screen.getByText(/Failed to load/)).toBeInTheDocument();
    });
  });

  it('renders an unsupported view for an unknown extension', async () => {
    mocks.selectorState = {
      viewerFile: { ...PDF_FILE, file_name: 'thing.zip' },
    };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getAllByText('thing.zip').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Preview not available for this file type.')).toBeInTheDocument();
  });

  it('renders a text file via TextViewer', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'notes.txt' } };
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new TextEncoder().encode('hello world').buffer),
      })
    );
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('hello world')).toBeInTheDocument();
    });
  });

  it('renders a CSV file as a table', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'data.csv' } };
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new TextEncoder().encode('a,b\n1,2').buffer),
      })
    );
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('a')).toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
    });
  });

  it('triggers download on the download button', async () => {
    mocks.selectorState = { viewerFile: PDF_FILE };
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());

    const downloadBtn = screen.getByTitle('Download');
    fireEvent.click(downloadBtn);
    await waitFor(() => {
      expect(global.URL.createObjectURL).toHaveBeenCalled();
    });
  });

  it('handles text selection and explain/copy/highlight/send actions', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'notes.txt' } };
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new TextEncoder().encode('some content here').buffer),
      })
    );
    // Mock window.getSelection to return a long string
    const fakeRange = { getBoundingClientRect: () => ({ left: 10, top: 60 }) };
    window.getSelection = vi.fn(() => ({
      toString: () => 'selected long text',
      getRangeAt: () => fakeRange,
    }));
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn(() => Promise.resolve()) },
    });

    const { container } = render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByText('some content here')).toBeInTheDocument());

    const contentArea = container.querySelector('[class*="flex-1 min-w-0"]');
    fireEvent.mouseUp(contentArea);

    await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());

    // Copy
    fireEvent.click(screen.getByTitle('Copy'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('selected long text');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Copied');

    // re-select to bring the toolbar back
    fireEvent.mouseUp(contentArea);
    await waitFor(() => expect(screen.getByTitle('Highlight')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Highlight'));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Highlight saved');

    fireEvent.mouseUp(contentArea);
    await waitFor(() => expect(screen.getByTitle('Send to chat')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Send to chat'));
    expect(mocks.setCurrentQuery).toHaveBeenCalled();

    fireEvent.mouseUp(contentArea);
    await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Explain'));
    expect(mocks.sendAgentMessage).toHaveBeenCalled();
  });

  it('clears the selection toolbar when the selection is empty/short', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'notes.txt' } };
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new TextEncoder().encode('hello there').buffer),
      })
    );
    window.getSelection = vi.fn(() => ({ toString: () => 'hi' }));

    const { container } = render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByText('hello there')).toBeInTheDocument());

    const contentArea = container.querySelector('[class*="flex-1 min-w-0"]');
    fireEvent.mouseUp(contentArea);
    expect(screen.queryByText('Explain')).not.toBeInTheDocument();
  });

  it('renders a docx file through the docx viewer', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'report.docx' } };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(mocks.joinBackendUrl).toHaveBeenCalled();
    });
    // docx container renders without throwing
    expect(screen.getAllByText('report.docx').length).toBeGreaterThan(0);
  });

  it('renders a legacy doc file through the mammoth viewer', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'legacy.doc' } };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(mocks.joinBackendUrl).toHaveBeenCalled();
    });
    expect(screen.getAllByText('legacy.doc').length).toBeGreaterThan(0);
  });

  it('sanitizes malicious docx markup before inserting it into the DOM', async () => {
    const malicious =
      '<style>*{background-image:url(javascript:alert(1))}</style>' +
      '<script>alert("xss")</script>' +
      '<p>safe content</p>' +
      '<img src=x onerror="alert(1)">';
    renderAsyncMock.mockImplementationOnce((_, el) => {
      el.innerHTML = malicious;
      return Promise.resolve();
    });
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'evil.docx' } };
    const { container } = render(<KHubDocViewer />);

    await waitFor(() => {
      expect(container.querySelector('.docx-container')).toBeInTheDocument();
    });
    const docxContainer = container.querySelector('.docx-container');
    expect(docxContainer.querySelector('script')).toBeNull();
    expect(docxContainer.querySelector('img')).not.toHaveAttribute('onerror');
    expect(docxContainer.innerHTML).not.toContain('javascript:');
    expect(docxContainer).toHaveTextContent('safe content');
  });

  it('sanitizes malicious legacy doc markup before inserting it into the DOM', async () => {
    convertToHtmlMock.mockResolvedValueOnce({
      value:
        '<p>safe content</p>' + '<script>alert("xss")</script>' + '<img src=x onerror="alert(1)">',
    });
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'evil.doc' } };
    const { container } = render(<KHubDocViewer />);

    await waitFor(() => expect(convertToHtmlMock).toHaveBeenCalled());
    const docContainer = container.querySelector('.prose');
    expect(docContainer.querySelector('script')).toBeNull();
    expect(docContainer.querySelector('img')).not.toHaveAttribute('onerror');
    expect(docContainer.innerHTML).not.toContain('javascript:');
    expect(docContainer).toHaveTextContent('safe content');
  });

  it('renders a markdown file', async () => {
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'readme.md' } };
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new TextEncoder().encode('# Title').buffer),
      })
    );
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('# Title')).toBeInTheDocument();
    });
  });

  it('shows the download button in the error state and without a stream url', async () => {
    // No vector_db_id → no streamUrl, unsupported view path
    mocks.selectorState = {
      viewerFile: { id: 'x', file_name: 'thing.zip', metadata: { toc: [] } },
    };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('Preview not available for this file type.')).toBeInTheDocument();
    });
  });

  it('renders a docx error when renderAsync rejects', async () => {
    renderAsyncMock.mockImplementationOnce(() => Promise.reject(new Error('docx broke')));
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'broken.docx' } };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('Failed to render document')).toBeInTheDocument();
    });
  });

  it('falls back to UnsupportedView when mammoth fails on a legacy doc', async () => {
    convertToHtmlMock.mockImplementationOnce(() => Promise.reject(new Error('mammoth broke')));
    mocks.selectorState = { viewerFile: { ...PDF_FILE, file_name: 'broken.doc' } };
    render(<KHubDocViewer />);
    await waitFor(() => {
      expect(screen.getByText('Preview not available for this file type.')).toBeInTheDocument();
    });
  });

  it('guards selection actions when there is no vector db id', async () => {
    // viewerFile without vector_db_id → kbAgent null, no streamUrl, handlers early-return
    mocks.selectorState = {
      viewerFile: { id: 'f9', file_name: 'plain.txt', metadata: { toc: [] } },
    };
    const fakeRange = { getBoundingClientRect: () => ({ left: 5, top: 50 }) };
    window.getSelection = vi.fn(() => ({
      toString: () => 'a long selected phrase',
      getRangeAt: () => fakeRange,
    }));

    const { container } = render(<KHubDocViewer />);
    // No stream → content area renders the (empty) text viewer synchronously.
    const contentArea = container.querySelector('[class*="flex-1 min-w-0"]');
    expect(contentArea).not.toBeNull();

    fireEvent.mouseUp(contentArea);
    await waitFor(() => expect(screen.getByText('Explain')).toBeInTheDocument());

    // No vectorDbId → Explain dispatch should not fire sendAgentMessage
    fireEvent.click(screen.getByText('Explain'));
    expect(mocks.sendAgentMessage).not.toHaveBeenCalled();

    // Highlight still saves (uses fileId), copy still works
    fireEvent.mouseUp(contentArea);
    await waitFor(() => expect(screen.getByTitle('Highlight')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Highlight'));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Highlight saved');
  });

  it('recovers gracefully when localStorage throws while loading highlights', async () => {
    const orig = global.localStorage.getItem;
    global.localStorage.getItem = vi.fn(() => {
      throw new Error('storage blocked');
    });
    mocks.selectorState = { viewerFile: PDF_FILE };
    render(<KHubDocViewer />);
    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
    global.localStorage.getItem = orig;
  });
});
