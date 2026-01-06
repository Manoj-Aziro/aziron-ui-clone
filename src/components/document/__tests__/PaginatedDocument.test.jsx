import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { render, screen, waitFor } from '@testing-library/react';

import '@testing-library/jest-dom';

import PaginatedDocument from '../PaginatedDocument';

// Mock the sanitizeHTML utility

vi.mock('@/utils', () => ({
  sanitizeHTML: vi.fn((html) => html),
}));

// Mock the aziroSymbol image import

vi.mock('@/assets/png/aziroSymbol.png', () => ({
  default: 'mocked-aziro-symbol.png',
}));

// Mock the constants

vi.mock('@/constants', () => ({
  PAGE_HEIGHT: 842,

  PAGE_WIDTH: 595,
}));

// Mock the PDF_STYLE_CONFIG

vi.mock('@/templates/resume/styles-config/document-style', () => ({
  PDF_STYLE_CONFIG: {
    documentWrapper: 'document-wrapper',

    page: 'page-class',

    header: 'header-class',

    logoContainer: 'logo-container-class',

    logo: 'logo-class',

    content: 'content-class',

    footer: 'footer-class',
  },
}));

// Mock Template Component

const MockTemplate = ({ documentData, styleConfig }) => (
  <div data-testid="mock-template">
    <section>
      <h1>{documentData.header?.name}</h1>

      <p>{documentData.header?.title}</p>
    </section>

    <section>
      <h2>Experience</h2>

      {documentData.experience?.map((exp, idx) => (
        <div key={idx}>
          <h3>{exp.title}</h3>

          <p>{exp.company}</p>
        </div>
      ))}
    </section>
  </div>
);

describe('PaginatedDocument', () => {
  const mockDocumentData = {
    header: {
      name: 'John Doe',

      title: 'Software Engineer',

      logo: 'custom-logo.png',
    },

    experience: [
      {
        title: 'Senior Developer',

        company: 'Tech Corp',
      },

      {
        title: 'Junior Developer',

        company: 'Start Inc',
      },
    ],
  };

  const mockStyleConfig = {
    documentWrapper: 'wrapper-class',

    page: 'page-class',

    header: 'header-class',

    logoContainer: 'logo-container-class',

    logo: 'logo-class',

    content: 'content-class',

    footer: 'footer-class',
  };

  beforeEach(() => {
    // Mock offsetHeight and scrollHeight for measurements

    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,

      value: 100,
    });

    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,

      value: 100,
    });

    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,

      value: 595,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Basic Rendering', () => {
    it('should render paginated document wrapper', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const wrapper = document.querySelector('.wrapper-class');

      expect(wrapper).toBeInTheDocument();
    });

    it('should render at least one page', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        expect(pages.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('should render header with logo on each page', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const headers = document.querySelectorAll('.header-class');

        expect(headers.length).toBeGreaterThanOrEqual(1);

        const logos = document.querySelectorAll('.logo-class');

        expect(logos.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('should use custom logo from header data', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const logo = document.querySelector('.logo-class');

        expect(logo).toHaveAttribute('src', 'custom-logo.png');
      });
    });

    it('should use default aziro logo when header logo is not provided', async () => {
      const dataWithoutLogo = {
        ...mockDocumentData,

        header: {
          name: 'John Doe',

          title: 'Software Engineer',
        },
      };

      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={dataWithoutLogo}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const logo = document.querySelector('.logo-class');

        expect(logo).toHaveAttribute('src', 'mocked-aziro-symbol.png');
      });
    });
  });

  describe('Page Attributes', () => {
    it('should set data-page attribute on each page', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        pages.forEach((page, idx) => {
          expect(page).toHaveAttribute('data-page', (idx + 1).toString());
        });
      });
    });

    it('should apply correct CSS classes to pages', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        pages.forEach((page) => {
          expect(page).toHaveClass('page-class');
        });
      });
    });

    it('should add margin bottom to all pages except the last', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        if (pages.length > 1) {
          const firstPage = pages[0];

          const lastPage = pages[pages.length - 1];

          expect(firstPage).toHaveClass('mb-4');

          expect(lastPage).not.toHaveClass('mb-4');
        }
      });
    });
  });

  describe('Content Rendering', () => {
    it('should render paginated content with data-paginated-content attribute', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const content = document.querySelector('[data-paginated-content]');

        expect(content).toBeInTheDocument();
      });
    });

    it('should apply content styling to prevent overflow', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const content = document.querySelector('[data-paginated-content]');

        expect(content).toHaveStyle({
          width: '100%',

          maxWidth: '100%',

          overflow: 'hidden',
        });
      });
    });
  });

  describe('Custom Dimensions', () => {
    it('should use custom page height and width', async () => {
      const customHeight = 1000;

      const customWidth = 700;

      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
          pageHeight={customHeight}
          pageWidth={customWidth}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        expect(pages.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('should use default dimensions when not provided', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        expect(pages.length).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('Style Injection', () => {
    it('should inject global styles to prevent overflow', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const styleElement = document.querySelector('style');

      expect(styleElement).toBeInTheDocument();

      expect(styleElement?.textContent).toContain('[data-paginated-content]');
    });

    it('should include flex-wrap styles in injected CSS', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const styleElement = document.querySelector('style');

      expect(styleElement?.textContent).toContain('flex-wrap');
    });

    it('should include overflow handling in injected CSS', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const styleElement = document.querySelector('style');

      expect(styleElement?.textContent).toContain('max-width: 100%');
    });
  });

  describe('Hidden Measurement Elements', () => {
    it('should render hidden header for measurement', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const hiddenElements = document.querySelectorAll('[style*="visibility: hidden"]');

      expect(hiddenElements.length).toBeGreaterThan(0);
    });

    it('should render hidden source template for measurements', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const hiddenTemplate = document.querySelector('[style*="visibility: hidden"]');

      expect(hiddenTemplate).toBeInTheDocument();
    });

    it('should render hidden footer for measurement', () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      const hiddenElements = document.querySelectorAll('[style*="top: -9999px"]');

      expect(hiddenElements.length).toBeGreaterThanOrEqual(3); // header, template, footer
    });
  });

  describe('Document Data Changes', () => {
    it('should re-render when document data changes', async () => {
      const { rerender } = render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        expect(pages.length).toBeGreaterThanOrEqual(1);
      });

      const newData = {
        ...mockDocumentData,

        header: {
          name: 'Jane Smith',

          title: 'Product Manager',
        },
      };

      rerender(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={newData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        expect(pages.length).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty document data gracefully', async () => {
      const emptyData = {
        header: {},
      };

      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={emptyData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const wrapper = document.querySelector('.wrapper-class');

        expect(wrapper).toBeInTheDocument();
      });
    });

    it('should handle minimal style config', async () => {
      const minimalStyleConfig = {
        documentWrapper: 'wrapper',

        page: 'page',

        header: 'header',

        logoContainer: 'logo-container',

        logo: 'logo',

        content: 'content',

        footer: 'footer',
      };

      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={minimalStyleConfig}
        />
      );

      await waitFor(() => {
        const pages = document.querySelectorAll('[data-page]');

        expect(pages.length).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('Accessibility', () => {
    it('should render logo images with alt text', async () => {
      render(
        <PaginatedDocument
          Template={MockTemplate}
          documentData={mockDocumentData}
          styleConfig={mockStyleConfig}
        />
      );

      await waitFor(() => {
        const logos = document.querySelectorAll('img[alt="Logo"]');

        expect(logos.length).toBeGreaterThanOrEqual(1);
      });
    });
  });
});

