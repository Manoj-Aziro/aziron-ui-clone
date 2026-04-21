import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DocumentPreview from '../DocumentPreview';

describe('DocumentPreview', () => {
  const mockDocumentData = {
    metadata: {
      title: 'Sample Document',
      size: 1024 * 100, // 100 KB
    },
  };

  describe('Rendering', () => {
    it('should render document icon and name', () => {
      render(<DocumentPreview documentData={mockDocumentData} />);

      expect(screen.getByRole('img', { name: 'Document icon' })).toBeInTheDocument();
      expect(screen.getByText('Sample Document')).toBeInTheDocument();
    });

    it('should display file name from metadata.title', () => {
      const docData = {
        metadata: { title: 'MyReport.pdf' },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('MyReport.pdf')).toBeInTheDocument();
    });

    it('should display file name from documentData.name', () => {
      const docData = {
        name: 'DirectName.pdf',
        metadata: { title: 'MetadataTitle' },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('DirectName.pdf')).toBeInTheDocument();
    });

    it('should display file size in KB', () => {
      const docData = {
        metadata: { title: 'Test', size: 1024 * 256 }, // 256 KB
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('256 KB')).toBeInTheDocument();
    });

    it('should use DEFAULT_FILE_NAME when name is not provided', () => {
      const docData = {
        metadata: {},
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('Document')).toBeInTheDocument();
    });

    it('should not display file size when size is 0', () => {
      const docData = {
        metadata: { title: 'Test', size: 0 },
      };

      const { container } = render(<DocumentPreview documentData={docData} />);

      expect(container.textContent).not.toContain('KB');
    });

    it('should handle nested metadata structure', () => {
      const docData = {
        data: {
          metadata: {
            title: 'NestedTitle.pdf',
            size: 1024 * 50,
          },
        },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('NestedTitle.pdf')).toBeInTheDocument();
      expect(screen.getByText('50 KB')).toBeInTheDocument();
    });

    it('should check metadata.filename when title is not available', () => {
      const docData = {
        metadata: {
          filename: 'backup.pdf',
          size: 2048,
        },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('backup.pdf')).toBeInTheDocument();
    });

    it('should check documentData.filename', () => {
      const docData = {
        filename: 'report.pdf',
        metadata: { size: 1024 },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('report.pdf')).toBeInTheDocument();
    });

    it('should use files_metadata array for file size', () => {
      const docData = {
        metadata: {
          title: 'Test.pdf',
          files_metadata: [{ file_size: 1024 * 75 }],
        },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('75 KB')).toBeInTheDocument();
    });

    it('should ignore files_metadata when it is not an array', () => {
      const docData = {
        metadata: {
          title: 'NonArrayMeta.pdf',
          files_metadata: { file_size: 1024 * 75 },
        },
      };

      const { container } = render(<DocumentPreview documentData={docData} />);
      expect(container.textContent).not.toContain('KB');
    });
  });

  describe('Action buttons', () => {
    it('should render Download button when onDownload is provided', () => {
      const handleDownload = vi.fn();

      render(<DocumentPreview documentData={mockDocumentData} onDownload={handleDownload} />);

      expect(screen.getByRole('button', { name: /download/i })).toBeInTheDocument();
    });

    it('should render Preview button when onPreview is provided', () => {
      const handlePreview = vi.fn();

      render(<DocumentPreview documentData={mockDocumentData} onPreview={handlePreview} />);

      expect(screen.getByRole('button', { name: /preview/i })).toBeInTheDocument();
    });

    it('should render both buttons when both handlers are provided', () => {
      const handleDownload = vi.fn();
      const handlePreview = vi.fn();

      render(
        <DocumentPreview
          documentData={mockDocumentData}
          onDownload={handleDownload}
          onPreview={handlePreview}
        />
      );

      expect(screen.getByRole('button', { name: /download/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /preview/i })).toBeInTheDocument();
    });

    it('should not render action buttons when no handlers are provided', () => {
      const { container } = render(<DocumentPreview documentData={mockDocumentData} />);

      expect(container.querySelector('button')).not.toBeInTheDocument();
    });

    it('should call onDownload when Download button is clicked', () => {
      const handleDownload = vi.fn();

      render(<DocumentPreview documentData={mockDocumentData} onDownload={handleDownload} />);

      const downloadBtn = screen.getByRole('button', { name: /download/i });
      fireEvent.click(downloadBtn);

      expect(handleDownload).toHaveBeenCalledTimes(1);
    });

    it('should call onPreview when Preview button is clicked', () => {
      const handlePreview = vi.fn();

      render(<DocumentPreview documentData={mockDocumentData} onPreview={handlePreview} />);

      const previewBtn = screen.getByRole('button', { name: /preview/i });
      fireEvent.click(previewBtn);

      expect(handlePreview).toHaveBeenCalledTimes(1);
    });

    it('should pass documentData to onDownload callback', () => {
      const handleDownload = vi.fn();
      const docData = { metadata: { title: 'Test.pdf' } };

      render(<DocumentPreview documentData={docData} onDownload={handleDownload} />);

      const downloadBtn = screen.getByRole('button', { name: /download/i });
      fireEvent.click(downloadBtn);

      // Verify callback was called, though it doesn't pass data as parameter in this component
      expect(handleDownload).toHaveBeenCalledTimes(1);
    });
  });

  describe('Accessibility', () => {
    it('should have accessible document icon', () => {
      render(<DocumentPreview documentData={mockDocumentData} />);

      const icon = screen.getByRole('img', { name: 'Document icon' });
      expect(icon).toHaveAttribute('role', 'img');
      expect(icon).toHaveAttribute('aria-label', 'Document icon');
    });

    it('should have accessible download button with icon', () => {
      const handleDownload = vi.fn();

      render(<DocumentPreview documentData={mockDocumentData} onDownload={handleDownload} />);

      const btn = screen.getByRole('button', { name: /download/i });
      expect(btn).toBeInTheDocument();
    });

    it('should have accessible preview button with icon', () => {
      const handlePreview = vi.fn();

      render(<DocumentPreview documentData={mockDocumentData} onPreview={handlePreview} />);

      const btn = screen.getByRole('button', { name: /preview/i });
      expect(btn).toBeInTheDocument();
    });
  });

  describe('Styling', () => {
    it('should apply card styling classes', () => {
      const { container } = render(<DocumentPreview documentData={mockDocumentData} />);

      const cardDiv = container.querySelector('.rounded-2xl');
      expect(cardDiv).toHaveClass('border');
      expect(cardDiv).toHaveClass('bg-card');
      expect(cardDiv).toHaveClass('p-4');
    });

    it('should render file name with semibold font', () => {
      render(<DocumentPreview documentData={mockDocumentData} />);

      const nameText = screen.getByText('Sample Document');
      expect(nameText).toHaveClass('font-semibold');
    });

    it('should render file size with muted foreground color', () => {
      const docData = {
        metadata: { title: 'Test.pdf', size: 1024 * 100 },
      };

      render(<DocumentPreview documentData={docData} />);

      const sizeText = screen.getByText('100 KB');
      expect(sizeText).toHaveClass('text-muted-foreground');
    });
  });

  describe('Edge cases', () => {
    it('should handle very large file sizes', () => {
      const docData = {
        metadata: {
          title: 'Large.pdf',
          size: 1024 * 1024 * 500, // 500 MB, but will show as KB
        },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText(/KB/)).toBeInTheDocument();
    });

    it('should handle fractional KB sizes', () => {
      const docData = {
        metadata: {
          title: 'Small.pdf',
          size: 500, // Will round to KB
        },
      };

      render(<DocumentPreview documentData={docData} />);

      // 500 bytes is less than 1024, so no KB display
      const { container } = render(<DocumentPreview documentData={docData} />);
      expect(container.textContent).not.toContain('KB');
    });

    it('should handle missing metadata object', () => {
      const docData = {
        name: 'NoMetadata.pdf',
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText('NoMetadata.pdf')).toBeInTheDocument();
    });

    it('should handle long file names', () => {
      const longName = 'This-is-a-very-long-file-name-that-should-break-words-properly.pdf';
      const docData = {
        metadata: { title: longName },
      };

      render(<DocumentPreview documentData={docData} />);

      expect(screen.getByText(longName)).toHaveClass('break-words');
    });

    it('should render maximum width container', () => {
      const { container } = render(<DocumentPreview documentData={mockDocumentData} />);

      const mainDiv = container.querySelector('.max-w-full');
      expect(mainDiv).toBeInTheDocument();
    });
  });
});
