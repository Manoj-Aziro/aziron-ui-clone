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
    { getAttribute: () => '1', getBoundingClientRect: () => ({ top: 0 }) },
    { getAttribute: () => '2', getBoundingClientRect: () => ({ top: 100 }) },
  ]),
  querySelector: vi.fn(() => ({ getBoundingClientRect: () => ({ top: 120 }) })),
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
    contentRef: { current: mockContent },
    isPanning: false,
    panModeActive: false,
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
});
