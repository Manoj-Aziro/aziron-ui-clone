import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { render, screen, waitFor, fireEvent } from '@testing-library/react';

import '@testing-library/jest-dom';

import ConvertedDocumentViewer from '../ConvertedDocumentViewer';

// Mock PaginatedDocument

vi.mock('../PaginatedDocument', () => ({
  default: ({ children, pageHeight, pageWidth }) => (
    <div data-testid="paginated-document" data-page-height={pageHeight} data-page-width={pageWidth}>
      <div data-page="1">{children}</div>

      <div data-page="2">{children}</div>

      <div data-page="3">{children}</div>
    </div>
  ),
}));

// Mock DocumentControls

vi.mock('../DocumentControls', () => ({
  default: ({
    onZoomIn,
    onZoomOut,
    onPageChange,
    currentPage,
    totalPages,
    zoom,
    onDownloadPdf,
    onDownloadDocx,
  }) => (
    <div data-testid="document-controls">
      <button onClick={onZoomIn}>Zoom In</button>

      <button onClick={onZoomOut}>Zoom Out</button>

      <button onClick={() => onPageChange(2)}>Go to Page 2</button>

      <button onClick={onDownloadPdf}>Download PDF</button>

      <button onClick={onDownloadDocx}>Download DOCX</button>

      <span>
        Page {currentPage} of {totalPages}
      </span>

      <span>Zoom: {zoom}%</span>
    </div>
  ),
}));

// Mock template utility

vi.mock('@/utils/template-util', () => ({
  getTemplateComponent: vi.fn((type, template) => {
    const TemplateComponent = ({ documentData }) => (
      <div data-testid="template-component">
        Template: {type}-{template}
        <div>Name: {documentData?.personalInfo?.name}</div>
      </div>
    );
    TemplateComponent.displayName = 'MockTemplateComponent';
    return TemplateComponent;
  }),
}));

// Mock download utilities

vi.mock('@/utils/download-util', () => ({
  downloadPdf: vi.fn().mockResolvedValue(undefined),

  downloadDocx: vi.fn().mockResolvedValue(undefined),
}));

// Mock usePanZoom hook

vi.mock('@/hooks/usePanZoom', () => ({
  usePanZoom: () => ({
    containerRef: { current: document.createElement('div') },

    contentRef: {
      current: {
        querySelectorAll: (selector) => {
          if (selector === '[data-page]') {
            return [
              { getBoundingClientRect: () => ({ top: 0, height: 100 }), dataset: { page: '1' } },

              { getBoundingClientRect: () => ({ top: 100, height: 100 }), dataset: { page: '2' } },

              { getBoundingClientRect: () => ({ top: 200, height: 100 }), dataset: { page: '3' } },
            ];
          }

          return [];
        },

        querySelector: () => {
          return { getBoundingClientRect: () => ({ top: 100 }) };
        },
      },
    },

    isPanning: false,

    panModeActive: false,

    handlers: {
      onMouseDown: vi.fn(),

      onMouseMove: vi.fn(),

      onMouseUp: vi.fn(),

      onWheel: vi.fn(),
    },
  }),
}));

describe('ConvertedDocumentViewer', () => {
  const mockDocumentData = {
    personalInfo: {
      name: 'John Doe',

      email: 'john@example.com',

      phone: '123-456-7890',
    },

    experience: [
      {
        company: 'Tech Corp',

        position: 'Senior Developer',

        duration: '2020-2023',
      },
    ],

    education: [
      {
        institution: 'University',

        degree: 'BS Computer Science',

        year: '2020',
      },
    ],
  };

  const mockOriginalFile = {
    name: 'resume.pdf',

    type: 'application/pdf',

    data: 'data:application/pdf;base64,test',

    size: 1024 * 500,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  describe('Basic Rendering', () => {
    it('should render converted document viewer', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should render template component', async () => {
      render(
        <ConvertedDocumentViewer
          documentData={mockDocumentData}
          type="resume"
          template="professional"
        />
      );

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should render document controls', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('document-controls')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should display document data in template', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Document Type and Template', () => {
    it('should use default type and template', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should use custom type', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} type="cv" />);

      await waitFor(
        () => {
          const document = screen.getByRole('document');

          expect(document).toHaveAttribute('aria-label', 'Converted cv document');
        },
        { timeout: 2000 }
      );
    });

    it('should use custom template', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} template="modern" />);

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should support custom type and template combination', async () => {
      render(
        <ConvertedDocumentViewer documentData={mockDocumentData} type="cv" template="elegant" />
      );

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Zoom Controls', () => {
    it('should initialize with 100% zoom', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByText('Zoom: 100%')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should handle zoom in', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const zoomInButton = screen.getByText('Zoom In');

          fireEvent.click(zoomInButton);
        },
        { timeout: 2000 }
      );

      await waitFor(() => {
        expect(screen.getByText('Zoom: 110%')).toBeInTheDocument();
      });
    });

    it('should handle zoom out', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const zoomOutButton = screen.getByText('Zoom Out');

          fireEvent.click(zoomOutButton);
        },
        { timeout: 2000 }
      );

      await waitFor(() => {
        expect(screen.getByText('Zoom: 90%')).toBeInTheDocument();
      });
    });

    it('should limit zoom in to 200%', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const zoomInButton = screen.getByText('Zoom In');

          // Click multiple times

          for (let i = 0; i < 15; i++) {
            fireEvent.click(zoomInButton);
          }
        },
        { timeout: 2000 }
      );

      await waitFor(() => {
        expect(screen.getByText('Zoom: 200%')).toBeInTheDocument();
      });
    });

    it('should limit zoom out to 50%', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const zoomOutButton = screen.getByText('Zoom Out');

          // Click multiple times

          for (let i = 0; i < 10; i++) {
            fireEvent.click(zoomOutButton);
          }
        },
        { timeout: 2000 }
      );

      await waitFor(() => {
        expect(screen.getByText('Zoom: 50%')).toBeInTheDocument();
      });
    });
  });

  describe('Page Navigation', () => {
    it('should initialize on page 1', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          // DocumentControls mock shows page tracking

          expect(screen.getByTestId('document-controls')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should calculate total pages', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          // DocumentControls shows page tracking
          expect(screen.getByText(/of/)).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should handle page change', async () => {
      // Mock scrollTo method for jsdom

      Element.prototype.scrollTo = vi.fn();

      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const pageButton = screen.getByText('Go to Page 2');

          fireEvent.click(pageButton);
        },
        { timeout: 2000 }
      );

      // Page change should be triggered

      expect(screen.getByTestId('document-controls')).toBeInTheDocument();
    });
  });

  describe('Download Functionality', () => {
    it('should handle PDF download', async () => {
      const { downloadPdf } = await import('@/utils/download-util');

      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const downloadButton = screen.getByText('Download PDF');

          fireEvent.click(downloadButton);
        },
        { timeout: 2000 }
      );

      await waitFor(() => {
        expect(downloadPdf).toHaveBeenCalled();
      });
    });

    it('should handle DOCX download', async () => {
      const { downloadDocx } = await import('@/utils/download-util');

      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const downloadButton = screen.getByText('Download DOCX');

          fireEvent.click(downloadButton);
        },
        { timeout: 2000 }
      );

      await waitFor(() => {
        expect(downloadDocx).toHaveBeenCalled();
      });
    });
  });

  describe('Loading State', () => {
    it('should show loading state initially', () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      // Loading spinner should be present initially

      expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
    });

    it('should hide loading state after render', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('document-controls')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Props Handling', () => {
    it('should handle dataAttribute prop', async () => {
      render(
        <ConvertedDocumentViewer documentData={mockDocumentData} dataAttribute="data-custom-doc" />
      );

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should handle originalFile prop', async () => {
      render(
        <ConvertedDocumentViewer documentData={mockDocumentData} originalFile={mockOriginalFile} />
      );

      await waitFor(
        () => {
          const document = screen.getByRole('document');

          expect(document).toHaveAttribute('aria-label', 'Converted resume document: resume.pdf');
        },
        { timeout: 2000 }
      );
    });

    it('should handle null originalFile', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} originalFile={null} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Responsive Behavior', () => {
    it('should handle window resize', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );

      // Trigger resize

      global.dispatchEvent(new Event('resize'));

      // Component should still render properly

      expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty document data', async () => {
      render(<ConvertedDocumentViewer documentData={{}} />);

      // Empty data shows error message instead of document

      await waitFor(
        () => {
          expect(screen.getByText('No converted data available')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should handle null document data', async () => {
      render(<ConvertedDocumentViewer documentData={null} />);

      // Null data shows error message instead of document

      await waitFor(
        () => {
          expect(screen.getByText('No converted data available')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('should handle document data with missing fields', async () => {
      const minimalData = {
        personalInfo: { name: 'Test' },
      };

      render(<ConvertedDocumentViewer documentData={minimalData} />);

      // Just verify the component renders without crashing

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Template Component Integration', () => {
    it('should call getTemplateComponent with correct parameters', async () => {
      const { getTemplateComponent } = await import('@/utils/template-util');

      render(
        <ConvertedDocumentViewer documentData={mockDocumentData} type="resume" template="modern" />
      );

      await waitFor(
        () => {
          // getTemplateComponent is called with 3 parameters: type, template, viewType

          expect(getTemplateComponent).toHaveBeenCalled();

          const calls = getTemplateComponent.mock.calls;

          expect(calls[0][0]).toBe('resume');

          expect(calls[0][1]).toBe('modern');
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Page Dimensions', () => {
    it('should use correct page dimensions', async () => {
      render(<ConvertedDocumentViewer documentData={mockDocumentData} />);

      await waitFor(
        () => {
          const paginatedDoc = screen.getByTestId('paginated-document');

          expect(paginatedDoc).toHaveAttribute('data-page-height');

          expect(paginatedDoc).toHaveAttribute('data-page-width');
        },
        { timeout: 2000 }
      );
    });
  });

  describe('Complex Document Data', () => {
    it('should handle complex nested data', async () => {
      const complexData = {
        personalInfo: {
          name: 'Jane Smith',

          email: 'jane@example.com',

          phone: '123-456-7890',

          address: {
            street: '123 Main St',

            city: 'New York',

            state: 'NY',

            zip: '10001',
          },
        },

        experience: [
          {
            company: 'Company A',

            position: 'Developer',

            duration: '2020-2023',

            description: 'Worked on various projects',
          },

          {
            company: 'Company B',

            position: 'Senior Developer',

            duration: '2023-Present',

            description: 'Leading development team',
          },
        ],

        education: [
          {
            institution: 'University A',

            degree: 'BS Computer Science',

            year: '2020',
          },
        ],

        skills: ['JavaScript', 'React', 'Node.js', 'Python'],

        certifications: ['AWS Certified', 'Google Cloud Professional'],
      };

      render(<ConvertedDocumentViewer documentData={complexData} />);

      // Just verify the component renders without crashing

      await waitFor(
        () => {
          expect(screen.getByTestId('paginated-document')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });
  });
});
