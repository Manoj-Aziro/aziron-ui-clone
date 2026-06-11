import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const renderAsync = vi.fn();

const pdfContainer = {
  offsetWidth: 700,
  scrollTop: 0,
  getBoundingClientRect: () => ({ top: 0 }),
  querySelector: vi.fn(() => ({ getBoundingClientRect: () => ({ top: 130 }) })),
  querySelectorAll: vi.fn(() => [
    { getAttribute: () => '1', getBoundingClientRect: () => ({ top: 0 }) },
    { getAttribute: () => '2', getBoundingClientRect: () => ({ top: 120 }) },
  ]),
  scrollTo: vi.fn(),
};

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
    isPanning: false,
    panModeActive: false,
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
});
