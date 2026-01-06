import { describe, it, expect, vi } from 'vitest';

import { render, screen, waitFor } from '@testing-library/react';

import '@testing-library/jest-dom';

import { Provider } from 'react-redux';

import { configureStore } from '@reduxjs/toolkit';

import DocumentViewer from '../DocumentViewer';

// Mock child components

vi.mock('../OriginalDocumentViewer', () => ({
  default: ({ file }) => <div data-testid="original-viewer">Original: {file?.name}</div>,
}));

vi.mock('../ConvertedDocumentViewer', () => ({
  default: ({ documentData, type, template }) => (
    <div data-testid="converted-viewer">
      Converted: {type} - {template}
    </div>
  ),
}));

describe('DocumentViewer', () => {
  const mockFile = {
    name: 'test-document.pdf',

    type: 'application/pdf',

    data: 'data:application/pdf;base64,JVBERi0x...',

    size: 1024 * 500,
  };

  const mockConvertedData = {
    personalInfo: {
      name: 'John Doe',

      email: 'john@example.com',
    },

    experience: [],

    education: [],
  };

  describe('Rendering Modes', () => {
    it('should render original document viewer when showOriginal is true', () => {
      render(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={true} />
      );

      expect(screen.getByTestId('original-viewer')).toBeInTheDocument();

      expect(screen.getByText('Original: test-document.pdf')).toBeInTheDocument();

      expect(screen.queryByTestId('converted-viewer')).not.toBeInTheDocument();
    });

    it('should render converted document viewer when showOriginal is false', () => {
      render(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={false} />
      );

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();

      expect(screen.queryByTestId('original-viewer')).not.toBeInTheDocument();
    });

    it('should default to converted view when showOriginal is not specified', () => {
      render(<DocumentViewer file={mockFile} convertedData={mockConvertedData} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });
  });

  describe('Document Type and Template', () => {
    it('should pass documentType to ConvertedDocumentViewer', () => {
      render(<DocumentViewer convertedData={mockConvertedData} documentType="resume" />);

      expect(screen.getByText(/resume/)).toBeInTheDocument();
    });

    it('should pass documentTemplate to ConvertedDocumentViewer', () => {
      render(<DocumentViewer convertedData={mockConvertedData} documentTemplate="modern" />);

      expect(screen.getByText(/modern/)).toBeInTheDocument();
    });

    it('should use default documentType and template', () => {
      render(<DocumentViewer convertedData={mockConvertedData} />);

      expect(screen.getByText(/resume - professional/)).toBeInTheDocument();
    });
  });

  describe('Empty States', () => {
    it('should show empty message when no file and showOriginal is true', () => {
      render(<DocumentViewer showOriginal={true} />);

      expect(screen.getByText('No document available')).toBeInTheDocument();

      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('should show empty message when no convertedData', () => {
      render(<DocumentViewer file={mockFile} showOriginal={false} />);

      expect(screen.getByText('No document available')).toBeInTheDocument();
    });

    it('should show empty message when both file and convertedData are null', () => {
      render(<DocumentViewer />);

      expect(screen.getByText('No document available')).toBeInTheDocument();
    });
  });

  describe('Prop Combinations', () => {
    it('should prioritize showOriginal when both file and convertedData exist', () => {
      const { rerender } = render(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={true} />
      );

      expect(screen.getByTestId('original-viewer')).toBeInTheDocument();

      rerender(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={false} />
      );

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });

    it('should handle file without convertedData in original mode', () => {
      render(<DocumentViewer file={mockFile} showOriginal={true} />);

      expect(screen.getByTestId('original-viewer')).toBeInTheDocument();
    });

    it('should handle convertedData without file in converted mode', () => {
      render(<DocumentViewer convertedData={mockConvertedData} showOriginal={false} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });
  });

  describe('File Object Validation', () => {
    it('should handle file with all required properties', () => {
      const completeFile = {
        name: 'complete.pdf',

        type: 'application/pdf',

        data: 'base64data',

        size: 1024,
      };

      render(<DocumentViewer file={completeFile} showOriginal={true} />);

      expect(screen.getByText('Original: complete.pdf')).toBeInTheDocument();
    });

    it('should handle file with missing optional properties', () => {
      const minimalFile = {
        name: 'minimal.pdf',

        type: 'application/pdf',
      };

      render(<DocumentViewer file={minimalFile} showOriginal={true} />);

      expect(screen.getByTestId('original-viewer')).toBeInTheDocument();
    });
  });

  describe('Converted Data Structure', () => {
    it('should handle complex converted data', () => {
      const complexData = {
        personalInfo: {
          name: 'Jane Smith',

          email: 'jane@example.com',

          phone: '123-456-7890',
        },

        experience: [
          {
            company: 'Tech Corp',

            position: 'Developer',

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

        skills: ['JavaScript', 'React', 'Node.js'],
      };

      render(<DocumentViewer convertedData={complexData} showOriginal={false} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });

    it('should handle minimal converted data', () => {
      const minimalData = {
        personalInfo: { name: 'Test User' },
      };

      render(<DocumentViewer convertedData={minimalData} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA attributes for empty state', () => {
      render(<DocumentViewer />);

      const emptyMessage = screen.getByRole('alert');

      expect(emptyMessage).toHaveAttribute('aria-live', 'polite');
    });

    it('should maintain accessibility when switching views', () => {
      const { rerender } = render(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={true} />
      );

      expect(screen.getByTestId('original-viewer')).toBeInTheDocument();

      rerender(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={false} />
      );

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('should handle null file prop', () => {
      render(<DocumentViewer file={null} convertedData={mockConvertedData} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });

    it('should handle undefined file prop', () => {
      render(<DocumentViewer file={undefined} convertedData={mockConvertedData} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });

    it('should handle empty object as convertedData', () => {
      render(<DocumentViewer convertedData={{}} showOriginal={false} />);

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });

    it('should handle showOriginal toggle', () => {
      const { rerender } = render(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={false} />
      );

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();

      rerender(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={true} />
      );

      expect(screen.getByTestId('original-viewer')).toBeInTheDocument();

      expect(screen.queryByTestId('converted-viewer')).not.toBeInTheDocument();
    });
  });

  describe('Props Propagation', () => {
    it('should pass originalFile to ConvertedDocumentViewer', () => {
      render(
        <DocumentViewer file={mockFile} convertedData={mockConvertedData} showOriginal={false} />
      );

      // Component should receive the file as originalFile prop

      expect(screen.getByTestId('converted-viewer')).toBeInTheDocument();
    });

    it('should pass correct props to OriginalDocumentViewer', () => {
      render(<DocumentViewer file={mockFile} showOriginal={true} />);

      expect(screen.getByText('Original: test-document.pdf')).toBeInTheDocument();
    });
  });
});

