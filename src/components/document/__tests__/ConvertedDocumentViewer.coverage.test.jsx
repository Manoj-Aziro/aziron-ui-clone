import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import '@testing-library/jest-dom';

// ---------------------------------------------------------------------------
// This suite complements ConvertedDocumentViewer.test.jsx and
// ConvertedDocumentViewer.extra.test.jsx by exercising the REAL DOM-driven
// logic that those suites stub out: calculateScale (offsetWidth math +
// ResizeObserver), the page-counting retry path, the scroll tracking handler
// and its panning early-return, page navigation, and timeout cleanup.
//
// IMPORTANT: ConvertedDocumentViewer attaches its OWN refs to the rendered
// container/content <div>s, so React overwrites whatever usePanZoom returns.
// That means getPages() reads the REAL content node. We therefore (a) render
// the [data-page] markers from the mocked PaginatedDocument so they live on
// the real content node, and (b) reach into the real container after render to
// stub offsetWidth / getBoundingClientRect for deterministic geometry.
// ---------------------------------------------------------------------------

// Toggleable panning flag so we can hit the isPanning early-return branch.
let panningFlag = false;
const panHandlers = {};

// STABLE ref objects. The component attaches its own ref={containerRef} /
// ref={contentRef}, so React populates THESE objects with the real DOM nodes.
// They must be stable across renders, otherwise React nulls the previous ref
// object on each re-render and handlers close over a null .current.
const containerRef = { current: null };
const contentRef = { current: null };

vi.mock('@/hooks/usePanZoom', () => ({
  usePanZoom: () => ({
    containerRef,
    contentRef,
    get isPanning() {
      return panningFlag;
    },
    panModeActive: false,
    handlers: panHandlers,
  }),
}));

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));

// Lightweight DocumentControls that surfaces the callbacks/state we assert on.
vi.mock('../DocumentControls', () => ({
  default: ({
    zoom,
    currentPage,
    totalPages,
    onZoomIn,
    onZoomOut,
    onPageChange,
    onDownloadPdf,
    onDownloadDocx,
  }) => (
    <div data-testid="controls">
      <span data-testid="zoom">{zoom}</span>
      <span data-testid="current-page">{currentPage}</span>
      <span data-testid="total-pages">{totalPages}</span>
      <button onClick={onZoomIn}>zoom-in</button>
      <button onClick={onZoomOut}>zoom-out</button>
      <button onClick={() => onPageChange(2)}>goto-2</button>
      <button onClick={() => onPageChange(99)}>goto-missing</button>
      <button onClick={onDownloadPdf}>dl-pdf</button>
      <button onClick={onDownloadDocx}>dl-docx</button>
    </div>
  ),
}));

// Render [data-page] markers so getPages() finds them on the real content node.
// pageCount is controlled per-test via the module-level pageCount variable.
let pageCount = 3;
vi.mock('../PaginatedDocument', () => ({
  default: ({ pageHeight, pageWidth }) => (
    <div data-testid="paged" data-h={pageHeight} data-w={pageWidth}>
      {Array.from({ length: pageCount }, (_, i) => (
        <div key={i} data-page={i + 1} data-testid={`page-${i + 1}`}>
          page {i + 1}
        </div>
      ))}
    </div>
  ),
}));

const getTemplateComponent = vi.fn();
vi.mock('@/utils/template-util', () => ({
  getTemplateComponent: (...args) => getTemplateComponent(...args),
}));

const downloadPdf = vi.fn();
const downloadDocx = vi.fn();
vi.mock('@/utils/download-util', () => ({
  downloadPdf: (...args) => downloadPdf(...args),
  downloadDocx: (...args) => downloadDocx(...args),
}));

import ConvertedDocumentViewer from '../ConvertedDocumentViewer';

// Stable documentData reference: a fresh literal each render would re-trigger
// the page-counting effect.
const DOC = { header: { name: 'doc' } };

// After render, stub geometry on the real container + page nodes so that the
// scroll/scale math operates on deterministic values. Each page is 100px tall.
function stubGeometry({ containerWidth = 600 } = {}) {
  const container = containerRef.current;
  Object.defineProperty(container, 'offsetWidth', { configurable: true, value: containerWidth });
  container.scrollTop = 0;
  container.getBoundingClientRect = () => ({ top: 0, left: 0, width: containerWidth, height: 800 });
  container.scrollTo = vi.fn();

  const pages = container.querySelectorAll('[data-page]');
  pages.forEach((page, idx) => {
    // Model a real layout: a page whose absolute offset is idx*100 reports a
    // viewport-relative top of (absoluteOffset - scrollTop). The component then
    // reconstructs the absolute offset as top - containerTop + scrollTop.
    const absoluteOffset = idx * 100;
    page.getBoundingClientRect = () => ({
      top: absoluteOffset - container.scrollTop,
      left: 0,
      width: 300,
      height: 100,
    });
    page.querySelector = () => null;
  });
  return container;
}

describe('ConvertedDocumentViewer coverage (real DOM logic)', () => {
  beforeEach(() => {
    panningFlag = false;
    pageCount = 3;
    getTemplateComponent.mockReset().mockReturnValue(function Tpl() {
      return <div>tpl</div>;
    });
    downloadPdf.mockReset();
    downloadDocx.mockReset();
  });

  afterEach(() => {
    containerRef.current = null;
    contentRef.current = null;
    vi.restoreAllMocks();
  });

  it('counts pages and clears the loading state', async () => {
    render(<ConvertedDocumentViewer documentData={DOC} />);

    // Initially busy while the DOM_RENDER_DELAY timer is pending.
    expect(screen.getByRole('document')).toHaveAttribute('aria-busy', 'true');

    await waitFor(
      () => {
        expect(screen.getByTestId('total-pages')).toHaveTextContent('3');
      },
      { timeout: 4000 }
    );
    await waitFor(
      () => {
        expect(screen.getByRole('document')).toHaveAttribute('aria-busy', 'false');
      },
      { timeout: 4000 }
    );
  });

  it('navigates to an existing page (scrollTo + currentPage update)', async () => {
    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    const container = stubGeometry();
    // contentRef.current already holds the real [data-page] nodes, so
    // handlePageChange finds [data-page="2"] and scrolls the container.
    fireEvent.click(screen.getByText('goto-2'));
    expect(container.scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'smooth' })
    );
    expect(screen.getByTestId('current-page')).toHaveTextContent('2');
  });

  it('ignores navigation to a page that does not exist', async () => {
    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    const container = stubGeometry();
    // There is no [data-page="99"] node, so handlePageChange finds nothing.
    fireEvent.click(screen.getByText('goto-missing'));
    expect(container.scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-page')).toHaveTextContent('1');
  });

  it('tracks the closest page on scroll', async () => {
    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    const container = stubGeometry();
    // Scroll so page 3 (top=200) is closest to scrollTop.
    container.scrollTop = 200;
    fireEvent.scroll(container);

    await waitFor(
      () => {
        expect(screen.getByTestId('current-page')).toHaveTextContent('3');
      },
      { timeout: 4000 }
    );
  });

  it('skips scroll tracking while panning is active', async () => {
    // isPanning is destructured at render time, so panning must be active when
    // the component renders for handleScroll to capture the early-return guard.
    panningFlag = true;
    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    const container = stubGeometry();
    container.scrollTop = 200;
    fireEvent.scroll(container);

    // Throttle window passes; currentPage must stay at 1 because of the guard.
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.getByTestId('current-page')).toHaveTextContent('1');
  });

  it('resolves loading via the retry path when no pages render initially', async () => {
    pageCount = 0; // PaginatedDocument renders no [data-page] markers
    render(<ConvertedDocumentViewer documentData={DOC} />);

    await waitFor(
      () => {
        expect(screen.getByRole('document')).toHaveAttribute('aria-busy', 'false');
      },
      { timeout: 4000 }
    );
    expect(screen.getByTestId('total-pages')).toHaveTextContent('0');
  });

  it('recalculates scale on window resize and on the ResizeObserver callback', async () => {
    let roCb;
    const OriginalRO = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(cb) {
        roCb = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    stubGeometry();
    expect(typeof roCb).toBe('function');
    roCb(); // observer-driven calculateScale
    fireEvent(window, new Event('resize')); // window-resize calculateScale

    // With offsetWidth 600 < PREVIEW_PAGE_WIDTH 900 the scale shrinks below 1.
    await waitFor(
      () => {
        const inner = screen.getByTestId('paged').parentElement;
        expect(inner.style.transform).not.toBe('scale(1)');
      },
      { timeout: 4000 }
    );

    window.ResizeObserver = OriginalRO;
  });

  it('bails out of calculateScale when the container is narrower than 100px', async () => {
    let roCb;
    const OriginalRO = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(cb) {
        roCb = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    stubGeometry({ containerWidth: 50 });
    roCb();
    fireEvent(window, new Event('resize'));

    // displayScale stays at its initial 1; zoom stays 100 => scale(1).
    const inner = screen.getByTestId('paged').parentElement;
    expect(inner.style.transform).toBe('scale(1)');

    window.ResizeObserver = OriginalRO;
  });

  it('cleans up the pending scroll timeout on unmount', async () => {
    const { unmount } = render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('total-pages')).toHaveTextContent('3'), {
      timeout: 4000,
    });

    const container = stubGeometry();
    const clearSpy = vi.spyOn(global, 'clearTimeout');
    // Populate scrollTimeoutRef.current...
    container.scrollTop = 100;
    fireEvent.scroll(container);
    // ...then unmount so the effect cleanup clears it.
    unmount();
    expect(clearSpy).toHaveBeenCalled();
  });

  it('downloads PDF and DOCX with the original file name', async () => {
    render(
      <ConvertedDocumentViewer
        documentData={DOC}
        type="cv"
        template="modern"
        originalFile={{ name: 'src.pdf' }}
      />
    );
    await waitFor(() => expect(screen.getByTestId('controls')).toBeInTheDocument(), {
      timeout: 4000,
    });

    fireEvent.click(screen.getByText('dl-pdf'));
    fireEvent.click(screen.getByText('dl-docx'));

    expect(downloadPdf).toHaveBeenCalledWith(DOC, 'cv', 'modern', 'src.pdf');
    expect(downloadDocx).toHaveBeenCalledWith(DOC, 'cv', 'modern', 'src.pdf');
  });

  it('shows the empty-state message when documentData is missing', () => {
    render(<ConvertedDocumentViewer documentData={null} />);
    expect(screen.getByText('No converted data available')).toBeInTheDocument();
    expect(
      screen.getByText('The document conversion did not produce any data')
    ).toBeInTheDocument();
  });

  it('shows the missing-template message when no preview template is found', () => {
    getTemplateComponent.mockReturnValue(null);
    render(<ConvertedDocumentViewer documentData={DOC} type="resume" template="ghost" />);
    expect(screen.getByText('Preview template not found: resume.ghost')).toBeInTheDocument();
  });

  it('logs and swallows download errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    downloadPdf.mockImplementationOnce(() => {
      throw new Error('pdf boom');
    });
    downloadDocx.mockImplementationOnce(() => {
      throw new Error('docx boom');
    });

    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('controls')).toBeInTheDocument(), {
      timeout: 4000,
    });

    fireEvent.click(screen.getByText('dl-pdf'));
    fireEvent.click(screen.getByText('dl-docx'));

    expect(errorSpy).toHaveBeenCalledWith('Failed to download as PDF:', expect.any(Error));
    expect(errorSpy).toHaveBeenCalledWith('Failed to download as DOCX:', expect.any(Error));
  });

  it('counts pages that appear only on the retry attempt', async () => {
    pageCount = 0; // first getPages() returns empty -> enters retry branch
    const { rerender } = render(<ConvertedDocumentViewer documentData={DOC} />);

    // Let the initial 1000ms timer fire (empty) and schedule the 200ms retry,
    // then make pages available so the retry picks them up.
    await new Promise((r) => setTimeout(r, 1050));
    pageCount = 2;
    rerender(<ConvertedDocumentViewer documentData={DOC} />);

    await waitFor(
      () => {
        expect(screen.getByTestId('total-pages')).toHaveTextContent('2');
      },
      { timeout: 4000 }
    );
  });

  it('exits the scroll handler early when there are no pages', async () => {
    pageCount = 0;
    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(
      () => expect(screen.getByRole('document')).toHaveAttribute('aria-busy', 'false'),
      {
        timeout: 4000,
      }
    );

    const container = containerRef.current;
    container.getBoundingClientRect = () => ({ top: 0 });
    container.scrollTop = 100;
    // Two scrolls in quick succession exercise the throttle clear branch too.
    fireEvent.scroll(container);
    fireEvent.scroll(container);

    await new Promise((r) => setTimeout(r, 200));
    // With no [data-page] nodes the handler bails; page stays at 1.
    expect(screen.getByTestId('current-page')).toHaveTextContent('1');
  });

  it('clamps zoom between 50% and 200%', async () => {
    render(<ConvertedDocumentViewer documentData={DOC} />);
    await waitFor(() => expect(screen.getByTestId('controls')).toBeInTheDocument(), {
      timeout: 4000,
    });

    for (let i = 0; i < 12; i++) fireEvent.click(screen.getByText('zoom-in'));
    expect(screen.getByTestId('zoom')).toHaveTextContent('200');

    for (let i = 0; i < 20; i++) fireEvent.click(screen.getByText('zoom-out'));
    expect(screen.getByTestId('zoom')).toHaveTextContent('50');
  });
});
