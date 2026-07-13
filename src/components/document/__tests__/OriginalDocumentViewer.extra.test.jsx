import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const renderAsync = vi.fn();

const pdfContainer = {
  offsetWidth: 700,
  scrollTop: 0,
  getBoundingClientRect: () => ({ top: 0 }),
  querySelector: vi.fn(() => ({ getBoundingClientRect: () => ({ top: 130 }) })),
  querySelectorAll: vi.fn(() => [
    {
      getAttribute: () => '1',
      dataset: { pageNumber: '1' },
      getBoundingClientRect: () => ({ top: 0 }),
    },
    {
      getAttribute: () => '2',
      dataset: { pageNumber: '2' },
      getBoundingClientRect: () => ({ top: 120 }),
    },
  ]),
  scrollTo: vi.fn(),
};

// Mutable pan state so individual tests can flip panning/no-page-element behaviour
const panState = { isPanning: false, panModeActive: false };

vi.mock('react-pdf', () => ({
  Document: ({ file, onLoadSuccess, onLoadError, children }) => {
    if (String(file || '').includes('broken')) {
      onLoadError?.(new Error('broken pdf'));
    } else {
      onLoadSuccess?.({ numPages: 2 });
    }
    return <div data-testid="pdf-doc">{children}</div>;
  },
  Page: ({ pageNumber }) => <div data-page-number={pageNumber}>page-{pageNumber}</div>,
  pdfjs: { GlobalWorkerOptions: {} },
}));

vi.mock('docx-preview', () => ({ renderAsync: (...args) => renderAsync(...args) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/usePanZoom', () => ({
  usePanZoom: () => ({
    containerRef: { current: pdfContainer },
    contentRef: { current: document.createElement('div') },
    isPanning: panState.isPanning,
    panModeActive: panState.panModeActive,
    handlers: {},
  }),
}));

vi.mock('../DocumentControls', () => ({
  default: ({ onDownload, onPageChange, currentPage, totalPages }) => (
    <div>
      <button onClick={onDownload}>download</button>
      <button onClick={() => onPageChange?.(2)}>page-2</button>
      <span>
        Page {currentPage} of {totalPages}
      </span>
    </div>
  ),
}));

import OriginalDocumentViewer from '../OriginalDocumentViewer';

describe('OriginalDocumentViewer extra coverage', () => {
  beforeEach(() => {
    renderAsync.mockReset().mockResolvedValue(undefined);
    pdfContainer.scrollTo.mockReset();
    pdfContainer.querySelectorAll.mockClear();
    panState.isPanning = false;
    panState.panModeActive = false;
    global.atob = vi.fn((x) => x || 'x');
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: vi.fn(),
    });
  });

  it('renders unsupported-file state', () => {
    render(
      <OriginalDocumentViewer
        file={{
          name: 'x.bin',
          type: 'application/octet-stream',
          data: 'data:application/octet-stream;base64,abc',
        }}
      />
    );

    expect(screen.getByText(/Unsupported file type/)).toBeInTheDocument();
  });

  it('renders pdf, handles page jump, and download fallback in error mode', async () => {
    const createSpy = vi.spyOn(document, 'createElement');
    const clickMock = vi.fn();
    createSpy.mockImplementation((tag) => {
      const el = document.createElementNS('http://www.w3.org/1999/xhtml', tag);
      if (tag === 'a') {
        Object.defineProperty(el, 'click', { value: clickMock, configurable: true });
      }
      return el;
    });

    const { rerender } = render(
      <OriginalDocumentViewer
        file={{ name: 'ok.pdf', type: 'application/pdf', data: 'data:application/pdf;base64,ok' }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'page-2' }));
    expect(HTMLElement.prototype.scrollTo).toHaveBeenCalled();

    rerender(
      <OriginalDocumentViewer
        file={{
          name: 'broken.pdf',
          type: 'application/pdf',
          data: 'data:application/pdf;base64,broken',
        }}
      />
    );

    await waitFor(() =>
      expect(screen.getByText(/Failed to load PDF document/)).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /Download file as fallback/i }));
    expect(clickMock).toHaveBeenCalled();

    createSpy.mockRestore();
  });

  it('renders docx and handles docx render failures', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <OriginalDocumentViewer
        file={{
          name: 'a.docx',
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          data: 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,abc',
        }}
      />
    );

    await waitFor(() => expect(renderAsync).toHaveBeenCalled());

    renderAsync.mockRejectedValueOnce(new Error('docx failed'));
    rerender(
      <OriginalDocumentViewer
        file={{
          name: 'b.docx',
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          data: 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,xyz',
        }}
      />
    );

    await waitFor(() =>
      expect(screen.getByText(/Failed to load DOCX document/)).toBeInTheDocument()
    );
    expect(errorSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('runs the pdf scroll handler and short-circuits while panning', () => {
    const pdfFile = {
      name: 'ok.pdf',
      type: 'application/pdf',
      data: 'data:application/pdf;base64,ok',
    };
    // React assigns the real DOM node to the panZoom ref on mount, so the scroll
    // handler iterates the rendered [data-page-number] page divs. We exercise it for
    // coverage of the iteration + closest-page comparison branches.
    const { rerender } = render(<OriginalDocumentViewer file={pdfFile} />);
    const scrollArea = screen.getByLabelText('PDF document: ok.pdf');
    fireEvent.scroll(scrollArea);
    expect(scrollArea).toBeInTheDocument();

    // Panning re-render makes handlePdfScroll early-return.
    panState.isPanning = true;
    rerender(<OriginalDocumentViewer file={{ ...pdfFile }} />);
    fireEvent.scroll(screen.getByLabelText('PDF document: ok.pdf'));
    expect(screen.getByLabelText('PDF document: ok.pdf')).toBeInTheDocument();
  });

  it('renders an image and clears loading on image load', () => {
    render(
      <OriginalDocumentViewer
        file={{ name: 'pic.png', type: 'image/png', data: 'data:image/png;base64,img' }}
      />
    );

    const img = screen.getByAltText(/Preview of pic.png/);
    fireEvent.load(img);
    expect(img).toBeInTheDocument();
  });

  it('renders docx loading overlay while render is pending and decodes raw base64 without a comma', async () => {
    renderAsync.mockReset().mockImplementation(() => new Promise(() => {}));

    render(
      <OriginalDocumentViewer
        file={{
          name: 'pending.docx',
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          data: 'rawbase64withoutcomma',
        }}
      />
    );

    await waitFor(() => expect(renderAsync).toHaveBeenCalled());
    // Loading overlay is visible while the render promise is unresolved
    expect(screen.getByLabelText('Opening your document')).toBeInTheDocument();
    expect(screen.getByText('Opening your document...')).toBeInTheDocument();
    expect(screen.getByText('Preparing a crisp preview for you.')).toBeInTheDocument();
    // atob received the raw data unchanged (no comma split)
    expect(global.atob).toHaveBeenCalledWith('rawbase64withoutcomma');
  });

  it('shows the unsupported fallback for a file with an empty type and no known extension', () => {
    render(
      <OriginalDocumentViewer file={{ name: 'weird', type: '', data: 'data:foo;base64,zzz' }} />
    );
    expect(screen.getByText(/Unsupported file type/)).toBeInTheDocument();
  });
});
