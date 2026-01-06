import { describe, it, expect, vi, beforeEach } from 'vitest';

import { render, screen, fireEvent, waitFor } from '@testing-library/react';

import '@testing-library/jest-dom';

import { FileUploadPreview } from '../file-upload-preview';

// Mock utils

vi.mock('@/utils', () => ({
  validateFile: vi.fn(),
}));

vi.mock('@/constants', () => ({
  MAX_FILE_SIZE_MB: 5,

  ALLOWED_FILE_TYPES: ['application/pdf', 'image/jpeg', 'image/png'],

  ALLOWED_FILE_EXTENSIONS: '.pdf,.jpg,.jpeg,.png',
}));

import { validateFile } from '@/utils';

describe('FileUploadPreview', () => {
  const mockOnFileSelect = vi.fn();

  const mockOnFileRemove = vi.fn();

  const mockOnValidationError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    validateFile.mockReturnValue(null); // No error by default
  });

  describe('File Input', () => {
    it('should render file upload button', () => {
      render(<FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />);

      expect(screen.getByRole('button', { name: /upload/i })).toBeInTheDocument();
    });

    it('should open file picker when button is clicked', () => {
      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const fileInput = container.querySelector('input[type="file"]');

      const clickSpy = vi.spyOn(fileInput, 'click');

      const button = screen.getByRole('button', { name: /upload/i });

      fireEvent.click(button);

      expect(clickSpy).toHaveBeenCalled();
    });

    it('should not open file picker when disabled', () => {
      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          disabled={true}
        />
      );

      const fileInput = container.querySelector('input[type="file"]');

      const clickSpy = vi.spyOn(fileInput, 'click');

      const button = screen.getByRole('button', { name: /upload/i });

      fireEvent.click(button);

      expect(clickSpy).not.toHaveBeenCalled();
    });
  });

  describe('File Selection', () => {
    it('should handle valid file selection', async () => {
      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(validateFile).toHaveBeenCalledWith(
          file,

          expect.objectContaining({
            maxSizeMB: 5,
          })
        );
      });

      expect(mockOnFileSelect).toHaveBeenCalledWith([file]);
    });

    it('should handle multiple file selection', async () => {
      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const file1 = new File(['content1'], 'test1.pdf', { type: 'application/pdf' });

      const file2 = new File(['content2'], 'test2.pdf', { type: 'application/pdf' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file1, file2],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(mockOnFileSelect).toHaveBeenCalledWith([file1, file2]);
      });
    });

    it('should reset input after file selection', async () => {
      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(fileInput.value).toBe('');
      });
    });
  });

  describe('File Validation', () => {
    it('should show error for invalid file', async () => {
      validateFile.mockReturnValue('File size exceeds 5MB');

      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          onValidationError={mockOnValidationError}
        />
      );

      const file = new File(['x'.repeat(6 * 1024 * 1024)], 'large.pdf', {
        type: 'application/pdf',
      });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(mockOnValidationError).toHaveBeenCalledWith('File size exceeds 5MB');
      });

      expect(mockOnFileSelect).not.toHaveBeenCalled();
    });

    it('should validate with custom maxFileSizeMB', async () => {
      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          maxFileSizeMB={10}
        />
      );

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(validateFile).toHaveBeenCalledWith(
          file,

          expect.objectContaining({
            maxSizeMB: 10,
          })
        );
      });
    });

    it('should validate with custom allowed types', async () => {
      const customTypes = ['application/pdf'];

      const customExtensions = '.pdf';

      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          allowedMimeTypes={customTypes}
          acceptedFileTypes={customExtensions}
        />
      );

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(validateFile).toHaveBeenCalledWith(
          file,

          expect.objectContaining({
            allowedTypes: customTypes,

            allowedExtensions: customExtensions,
          })
        );
      });
    });

    it('should handle validation errors for multiple files', async () => {
      validateFile

        .mockReturnValueOnce(null) // First file valid

        .mockReturnValueOnce('Invalid file type'); // Second file invalid

      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          onValidationError={mockOnValidationError}
        />
      );

      const file1 = new File(['content1'], 'test1.pdf', { type: 'application/pdf' });

      const file2 = new File(['content2'], 'test2.exe', { type: 'application/x-msdownload' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file1, file2],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(mockOnValidationError).toHaveBeenCalled();
      });

      // Only valid file should be passed

      expect(mockOnFileSelect).toHaveBeenCalledWith([file1]);
    });
  });

  describe('File Preview', () => {
    it('should show image preview for image files', async () => {
      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const imageFile = new File(['image'], 'test.jpg', { type: 'image/jpeg' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [imageFile],

        writable: false,
      });

      // Mock FileReader

      const mockFileReader = {
        readAsDataURL: vi.fn(),

        onload: null,

        result: 'data:image/jpeg;base64,xyz',
      };

      global.FileReader = vi.fn(() => mockFileReader);

      fireEvent.change(fileInput);

      // Trigger FileReader onload

      await waitFor(() => {
        if (mockFileReader.onload) {
          mockFileReader.onload();
        }
      });
    });

    it('should not show preview when hidePreview is true', () => {
      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          hidePreview={true}
        />
      );

      expect(container.querySelector('[data-testid="file-preview"]')).not.toBeInTheDocument();
    });
  });

  describe('File Removal', () => {
    it('should remove selected file', async () => {
      const { container, rerender } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(mockOnFileSelect).toHaveBeenCalled();
      });

      // Simulate removing file by finding and clicking remove button

      const removeButton = container.querySelector('[aria-label*="Remove"]');

      if (removeButton) {
        fireEvent.click(removeButton);

        await waitFor(() => {
          expect(mockOnFileRemove).toHaveBeenCalled();
        });
      }
    });
  });

  describe('Custom Children', () => {
    it('should render custom children', () => {
      render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove}>
          <div data-testid="custom-content">Custom Upload Area</div>
        </FileUploadPreview>
      );

      expect(screen.getByTestId('custom-content')).toBeInTheDocument();

      expect(screen.getByText('Custom Upload Area')).toBeInTheDocument();
    });
  });

  describe('Accepted File Types', () => {
    it('should set accept attribute on file input', () => {
      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          acceptedFileTypes=".pdf,.docx"
        />
      );

      const fileInput = container.querySelector('input[type="file"]');

      expect(fileInput).toHaveAttribute('accept', '.pdf,.docx');
    });
  });

  describe('Error Display', () => {
    it('should display validation error message', async () => {
      validateFile.mockReturnValue('File is too large');

      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const file = new File(['x'.repeat(6 * 1024 * 1024)], 'large.pdf', {
        type: 'application/pdf',
      });

      const fileInput = container.querySelector('input[type="file"]');

      Object.defineProperty(fileInput, 'files', {
        value: [file],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(screen.getByText(/File is too large/i)).toBeInTheDocument();
      });
    });

    it('should clear error when valid file is selected', async () => {
      validateFile

        .mockReturnValueOnce('Invalid file') // First selection invalid

        .mockReturnValueOnce(null); // Second selection valid

      const { container } = render(
        <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
      );

      const invalidFile = new File(['content'], 'test.exe', {
        type: 'application/x-msdownload',
      });

      const fileInput = container.querySelector('input[type="file"]');

      // First selection - invalid

      Object.defineProperty(fileInput, 'files', {
        value: [invalidFile],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(screen.getByText(/Invalid file/i)).toBeInTheDocument();
      });

      // Second selection - valid

      const validFile = new File(['content'], 'test.pdf', { type: 'application/pdf' });

      Object.defineProperty(fileInput, 'files', {
        value: [validFile],

        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(screen.queryByText(/Invalid file/i)).not.toBeInTheDocument();
      });
    });
  });

  describe('Custom ClassName', () => {
    it('should apply custom className', () => {
      const { container } = render(
        <FileUploadPreview
          onFileSelect={mockOnFileSelect}
          onFileRemove={mockOnFileRemove}
          className="custom-upload"
        />
      );

      expect(container.firstChild).toHaveClass('custom-upload');
    });
  });
});

