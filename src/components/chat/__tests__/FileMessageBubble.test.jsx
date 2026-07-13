import { describe, it, expect, vi } from 'vitest';

import { render, screen, fireEvent } from '@testing-library/react';

import '@testing-library/jest-dom';

import FileMessageBubble from '../FileMessageBubble';

describe('FileMessageBubble', () => {
  const mockPDFFile = {
    name: 'test-document.pdf',

    size: 1024 * 500, // 500KB

    type: 'application/pdf',

    uploadStatus: 'idle',
  };

  const mockImageFile = {
    name: 'test-image.jpg',

    size: 1024 * 200, // 200KB

    type: 'image/jpeg',

    preview: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...',

    uploadStatus: 'idle',
  };

  describe('Rendering', () => {
    it('should render with PDF file', () => {
      render(<FileMessageBubble fileAttachment={mockPDFFile} />);

      expect(screen.getByText('test-document.pdf')).toBeInTheDocument();

      expect(screen.getByText('500.0 KB')).toBeInTheDocument();

      expect(screen.getByText('PDF')).toBeInTheDocument();
    });

    it('should render with image file and show preview', () => {
      render(<FileMessageBubble fileAttachment={mockImageFile} />);

      expect(screen.getByText('test-image.jpg')).toBeInTheDocument();

      expect(screen.getByText('200.0 KB')).toBeInTheDocument();

      const img = screen.getByAltText('test-image.jpg');

      expect(img).toBeInTheDocument();

      expect(img).toHaveAttribute('src', mockImageFile.preview);
    });

    it('should return null when fileAttachment is null', () => {
      const { container } = render(<FileMessageBubble fileAttachment={null} />);

      expect(container.firstChild).toBeNull();
    });

    it('should handle missing file properties gracefully', () => {
      const incompleteFile = { name: 'test.pdf' };

      render(<FileMessageBubble fileAttachment={incompleteFile} />);

      expect(screen.getByText('test.pdf')).toBeInTheDocument();

      expect(screen.getByText('Unknown size')).toBeInTheDocument();
    });
  });

  describe('File Type Icons', () => {
    it('should display PDF icon for PDF files', () => {
      const { container } = render(<FileMessageBubble fileAttachment={mockPDFFile} />);

      expect(container.querySelector('[class*="text-red-500"]')).toBeInTheDocument();
    });

    it('should display image icon for image files', () => {
      const imageFile = { ...mockImageFile, preview: null };

      const { container } = render(<FileMessageBubble fileAttachment={imageFile} />);

      expect(container.querySelector('[class*="text-blue-500"]')).toBeInTheDocument();
    });

    it('should display document icon for Word files', () => {
      const wordFile = {
        name: 'document.docx',

        size: 1024,

        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',

        uploadStatus: 'idle',
      };

      const { container } = render(<FileMessageBubble fileAttachment={wordFile} />);

      expect(container.querySelector('[class*="text-blue-600"]')).toBeInTheDocument();
    });

    it('should display generic file icon for unknown types', () => {
      const unknownFile = {
        name: 'file.xyz',

        size: 1024,

        type: 'application/octet-stream',

        uploadStatus: 'idle',
      };

      const { container } = render(<FileMessageBubble fileAttachment={unknownFile} />);

      expect(container.querySelector('[class*="text-gray-500"]')).toBeInTheDocument();
    });
  });

  describe('Upload Progress', () => {
    it('should show progress bar when uploading', () => {
      const uploadingFile = {
        ...mockPDFFile,

        uploadStatus: 'uploading',

        uploadProgress: 45,
      };

      render(<FileMessageBubble fileAttachment={uploadingFile} />);

      expect(screen.getByText('45%')).toBeInTheDocument();

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    it('should show loading spinner when uploading', () => {
      const uploadingFile = {
        ...mockPDFFile,

        uploadStatus: 'uploading',

        uploadProgress: 30,
      };

      const { container } = render(<FileMessageBubble fileAttachment={uploadingFile} />);

      expect(container.querySelector('[class*="animate-spin"]')).toBeInTheDocument();
    });

    it('should show check icon when completed', () => {
      const completedFile = {
        ...mockPDFFile,

        uploadStatus: 'completed',

        uploadProgress: 100,
      };

      const { container } = render(<FileMessageBubble fileAttachment={completedFile} />);

      expect(container.querySelector('[class*="text-green-500"]')).toBeInTheDocument();
    });

    it('should not show progress bar when upload is completed', () => {
      const completedFile = {
        ...mockPDFFile,

        uploadStatus: 'completed',
      };

      render(<FileMessageBubble fileAttachment={completedFile} />);

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    it('should hide file type when uploading', () => {
      const uploadingFile = {
        ...mockPDFFile,

        uploadStatus: 'uploading',

        uploadProgress: 50,
      };

      render(<FileMessageBubble fileAttachment={uploadingFile} />);

      expect(screen.queryByText('PDF')).not.toBeInTheDocument();
    });
  });

  describe('File Size Formatting', () => {
    it('should format bytes correctly', () => {
      const smallFile = { ...mockPDFFile, size: 512 };

      render(<FileMessageBubble fileAttachment={smallFile} />);

      expect(screen.getByText('512 B')).toBeInTheDocument();
    });

    it('should format kilobytes correctly', () => {
      const kbFile = { ...mockPDFFile, size: 1024 * 50 };

      render(<FileMessageBubble fileAttachment={kbFile} />);

      expect(screen.getByText('50.0 KB')).toBeInTheDocument();
    });

    it('should format megabytes correctly', () => {
      const mbFile = { ...mockPDFFile, size: 1024 * 1024 * 2.5 };

      render(<FileMessageBubble fileAttachment={mbFile} />);

      expect(screen.getByText('2.5 MB')).toBeInTheDocument();
    });
  });

  describe('Click Interactions', () => {
    it('should call onClick when clicked', () => {
      const handleClick = vi.fn();

      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={handleClick} />);

      const bubble = screen.getByRole('button');

      fireEvent.click(bubble);

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('should handle Enter key press', () => {
      const handleClick = vi.fn();

      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={handleClick} />);

      const bubble = screen.getByRole('button');

      fireEvent.keyDown(bubble, { key: 'Enter', code: 'Enter' });

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('should not respond to other keys', () => {
      const handleClick = vi.fn();

      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={handleClick} />);

      const bubble = screen.getByRole('button');

      fireEvent.keyDown(bubble, { key: 'Space', code: 'Space' });

      expect(handleClick).not.toHaveBeenCalled();
    });

    it('should ignore Space key press', () => {
      const handleClick = vi.fn();

      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={handleClick} />);

      const bubble = screen.getByRole('button');

      fireEvent.keyDown(bubble, { key: ' ', code: 'Space' });

      expect(handleClick).not.toHaveBeenCalled();
    });

    it('should be non-clickable without onClick handler', () => {
      const { container } = render(<FileMessageBubble fileAttachment={mockPDFFile} />);

      const bubble = container.querySelector('[role="article"]');

      expect(bubble).toBeInTheDocument();

      expect(bubble).not.toHaveAttribute('tabindex');
    });
  });

  describe('Image Preview Error Handling', () => {
    it('should fallback to icon when image fails to load', () => {
      const { container } = render(<FileMessageBubble fileAttachment={mockImageFile} />);

      const img = screen.getByAltText('test-image.jpg');

      fireEvent.error(img);

      // After error, it should render icon fallback in the same component instance.
      expect(screen.queryByAltText('test-image.jpg')).not.toBeInTheDocument();
      expect(container.querySelector('[class*="text-blue-500"]')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper aria-label', () => {
      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={() => {}} />);

      expect(screen.getByLabelText('Attached file: test-document.pdf')).toBeInTheDocument();
    });

    it('should be keyboard accessible when clickable', () => {
      const handleClick = vi.fn();

      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={handleClick} />);

      const bubble = screen.getByRole('button');

      expect(bubble).toHaveAttribute('tabindex', '0');
    });

    it('should have proper role when clickable', () => {
      render(<FileMessageBubble fileAttachment={mockPDFFile} onClick={() => {}} />);

      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    it('should have proper role when not clickable', () => {
      render(<FileMessageBubble fileAttachment={mockPDFFile} />);

      expect(screen.getByRole('article')).toBeInTheDocument();
    });
  });

  describe('Styling', () => {
    it('should apply custom className', () => {
      const { container } = render(
        <FileMessageBubble fileAttachment={mockPDFFile} className="custom-class" />
      );

      expect(container.firstChild).toHaveClass('custom-class');
    });

    it('should apply hover styles when clickable', () => {
      const { container } = render(
        <FileMessageBubble fileAttachment={mockPDFFile} onClick={() => {}} />
      );

      expect(container.firstChild).toHaveClass('cursor-pointer');
    });
  });

  describe('Additional file type branches', () => {
    it('should derive PDF from MIME type when filename has no extension', () => {
      const file = {
        name: 'invoice',
        size: 2048,
        type: 'application/pdf',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('PDF')).toBeInTheDocument();
    });

    it('should derive DOCX from MIME when filename has no extension', () => {
      const file = {
        name: 'contract',
        size: 2048,
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('DOCX')).toBeInTheDocument();
    });

    it('should derive XLSX from sheet MIME', () => {
      const file = {
        name: 'finance',
        size: 4096,
        type: 'application/sheet',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('XLSX')).toBeInTheDocument();
    });

    it('should derive PPTX from presentation MIME', () => {
      const file = {
        name: 'pitch',
        size: 4096,
        type: 'application/presentation',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('PPTX')).toBeInTheDocument();
    });

    it('should derive TXT from text/plain MIME', () => {
      const file = {
        name: 'notes',
        size: 120,
        type: 'text/plain',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('TXT')).toBeInTheDocument();
    });

    it('should derive image subtype when no extension exists', () => {
      const file = {
        name: 'image-no-ext',
        size: 120,
        type: 'image/webp',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('WEBP')).toBeInTheDocument();
    });

    it('should derive generic subtype for unknown application MIME', () => {
      const file = {
        name: 'custom',
        size: 120,
        type: 'application/abcde',
        uploadStatus: 'idle',
      };

      render(<FileMessageBubble fileAttachment={file} />);
      expect(screen.getByText('ABCDE')).toBeInTheDocument();
    });

    it('should hide file type when both name and type are missing', () => {
      render(<FileMessageBubble fileAttachment={{ size: 200, uploadStatus: 'idle' }} />);
      expect(screen.queryByText(/^[A-Z0-9]+$/)).not.toBeInTheDocument();
    });

    it('should return null file type when name has no extension and type is missing', () => {
      render(
        <FileMessageBubble fileAttachment={{ name: 'README', size: 200, uploadStatus: 'idle' }} />
      );
      expect(screen.queryByText('README')).toBeInTheDocument();
      expect(screen.queryByTitle(/File type:/)).not.toBeInTheDocument();
    });

    it('should return null when type subtype is too long', () => {
      render(
        <FileMessageBubble
          fileAttachment={{
            name: 'artifact',
            size: 200,
            type: 'application/averyverylongsubtype',
            uploadStatus: 'idle',
          }}
        />
      );

      expect(screen.queryByTitle(/File type:/)).not.toBeInTheDocument();
    });
  });
});
