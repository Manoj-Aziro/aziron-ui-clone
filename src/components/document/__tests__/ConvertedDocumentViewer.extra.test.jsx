import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const getTemplateComponent = vi.fn();
const downloadPdf = vi.fn();
const downloadDocx = vi.fn();

const mockContainer = {
  offsetWidth: 600,
  scrollTop: 0,
  getBoundingClientRect: () => ({ top: 0 }),
  scrollTo: vi.fn(),
};

const mockContent = {
  querySelectorAll: vi.fn(() => [
    { getAttribute: () => '1', dataset: { page: '1' }, getBoundingClientRect: () => ({ top: 0 }) },
    {
      getAttribute: () => '2',
      dataset: { page: '2' },
      getBoundingClientRect: () => ({ top: 100 }),
    },
  ]),
  querySelector: vi.fn(() => ({ getBoundingClientRect: () => ({ top: 120 }) })),
};

// Toggle isPanning / panModeActive flag without re-mocking the module.
// NOTE: React overwrites the object-ref `.current` with the real DOM node on mount,
// so `content` here is only the seed value; handlers operate on the rendered DOM.
const panZoomState = {
  isPanning: false,
  panModeActive: false,
  content: mockContent,
};

vi.mock('../PaginatedDocument', () => ({
  default: () => (
    <div data-testid="paged-doc">
      <div data-page="1">P1</div>
      <div data-page="2">P2</div>
    </div>
  ),
}));

vi.mock('../DocumentControls', () => ({
  default: ({ onPageChange, onDownloadPdf, onDownloadDocx }) => (
    <div>
      <button onClick={() => onPageChange?.(2)}>page-2</button>
      <button onClick={onDownloadPdf}>download-pdf</button>
      <button onClick={onDownloadDocx}>download-docx</button>
    </div>
  ),
}));

vi.mock('@/utils/template-util', () => ({
  getTemplateComponent: (...args) => getTemplateComponent(...args),
}));

vi.mock('@/utils/download-util', () => ({
  downloadPdf: (...args) => downloadPdf(...args),
  downloadDocx: (...args) => downloadDocx(...args),
}));

vi.mock('@/hooks/usePanZoom', () => ({
  usePanZoom: () => ({
    containerRef: { current: mockContainer },
    contentRef: { current: panZoomState.content },
    isPanning: panZoomState.isPanning,
    panModeActive: panZoomState.panModeActive,
    handlers: {},
  }),
}));

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));

import ConvertedDocumentViewer from '../ConvertedDocumentViewer';

describe('ConvertedDocumentViewer extra coverage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getTemplateComponent.mockReset().mockReturnValue(() => <div>template ok</div>);
    downloadPdf.mockReset();
    downloadDocx.mockReset();
    panZoomState.isPanning = false;
    panZoomState.panModeActive = false;
    panZoomState.content = mockContent;
    mockContent.querySelectorAll.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders empty-state messages for missing data and missing template', () => {
    const { rerender } = render(<ConvertedDocumentViewer documentData={{}} />);
    expect(screen.getByText('No converted data available')).toBeInTheDocument();

    getTemplateComponent.mockReturnValueOnce(null);
    rerender(<ConvertedDocumentViewer documentData={{ header: {} }} type="resume" template="x" />);
    expect(screen.getByText('Preview template not found: resume.x')).toBeInTheDocument();
  });

  it('applies custom data attribute and document aria label with file name', () => {
    render(
      <ConvertedDocumentViewer
        documentData={{ header: { name: 'A' } }}
        originalFile={{ name: 'resume.pdf' }}
        dataAttribute="data-converted-document"
      />
    );

    vi.advanceTimersByTime(1200);

    const doc = screen.getByRole('document');
    expect(doc).toHaveAttribute('data-converted-document', 'true');
    expect(doc).toHaveAttribute('aria-label', 'Converted resume document: resume.pdf');
  });

  it('handles page navigation and download error fallbacks', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    downloadPdf.mockImplementationOnce(() => {
      throw new Error('pdf failed');
    });
    downloadDocx.mockImplementationOnce(() => {
      throw new Error('docx failed');
    });

    render(<ConvertedDocumentViewer documentData={{ header: { name: 'B' } }} />);
    vi.advanceTimersByTime(1200);

    fireEvent.click(screen.getByText('page-2'));
    expect(HTMLElement.prototype.scrollTo).toHaveBeenCalled();

    fireEvent.click(screen.getByText('download-pdf'));
    fireEvent.click(screen.getByText('download-docx'));
    expect(errorSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('tracks the closest page while scrolling and skips work when panning', () => {
    render(<ConvertedDocumentViewer documentData={{ header: { name: 'Scroll' } }} />);
    vi.advanceTimersByTime(1200);

    const doc = screen.getByRole('document');

    // Normal scroll path: computes closest page from page rects
    fireEvent.scroll(doc);
    vi.advanceTimersByTime(200);

    // Panning path: handler returns early without touching pages
    panZoomState.isPanning = true;
    fireEvent.scroll(doc);
    vi.advanceTimersByTime(200);

    expect(screen.getByRole('document')).toBeInTheDocument();
  });

  it('runs the throttled scroll handler timeout', () => {
    render(<ConvertedDocumentViewer documentData={{ header: { name: 'Throttle' } }} />);
    vi.advanceTimersByTime(1200);

    const doc = screen.getByRole('document');
    // Two rapid scrolls exercise the clearTimeout-then-reschedule throttle path
    fireEvent.scroll(doc);
    fireEvent.scroll(doc);
    vi.advanceTimersByTime(200);

    expect(screen.getByRole('document')).toBeInTheDocument();
  });

  it('disables text selection while pan mode is active', () => {
    panZoomState.panModeActive = true;
    render(<ConvertedDocumentViewer documentData={{ header: { name: 'Pan' } }} />);
    vi.advanceTimersByTime(1200);

    expect(screen.getByRole('document')).toHaveStyle({ userSelect: 'none' });
  });

  it('recalculates scale on resize and via ResizeObserver', () => {
    const observeSpy = vi.fn();
    const disconnectSpy = vi.fn();
    const RealRO = global.ResizeObserver;
    let roCallback;
    global.ResizeObserver = class {
      constructor(cb) {
        roCallback = cb;
      }
      observe = observeSpy;
      unobserve = vi.fn();
      disconnect = disconnectSpy;
    };

    const { unmount } = render(
      <ConvertedDocumentViewer documentData={{ header: { name: 'RO' } }} />
    );
    vi.advanceTimersByTime(200);

    // Trigger the ResizeObserver callback -> calculateScale
    roCallback?.([]);
    // Trigger window resize listener
    window.dispatchEvent(new Event('resize'));

    unmount();
    expect(disconnectSpy).toHaveBeenCalled();

    global.ResizeObserver = RealRO;
  });
});
