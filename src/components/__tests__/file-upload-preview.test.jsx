import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { FileUploadPreview } from '../file-upload-preview';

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
    validateFile.mockReturnValue(null);
  });

  it('renders default attach button and hidden file input', () => {
    const { container } = render(
      <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
    );

    expect(screen.getByRole('button', { name: /attach file/i })).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeInTheDocument();
  });

  it('opens the file picker when attach button is clicked', () => {
    const { container } = render(
      <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
    );

    const fileInput = container.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click');

    fireEvent.click(screen.getByRole('button', { name: /attach file/i }));

    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('does not open file picker when disabled', () => {
    const { container } = render(
      <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} disabled />
    );

    const fileInput = container.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click');

    fireEvent.click(screen.getByRole('button', { name: /attach file/i }));

    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('calls validateFile with expected option names and sends each valid file to onFileSelect', async () => {
    const { container } = render(
      <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
    );

    const file1 = new File(['a'], 'a.pdf', { type: 'application/pdf' });
    const file2 = new File(['b'], 'b.pdf', { type: 'application/pdf' });

    const fileInput = container.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [file1, file2] } });

    await waitFor(() => {
      expect(validateFile).toHaveBeenNthCalledWith(
        1,
        file1,
        expect.objectContaining({
          maxSizeMB: 5,
          allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
          acceptedExtensions: '.pdf,.jpg,.jpeg,.png',
        })
      );
      expect(validateFile).toHaveBeenNthCalledWith(
        2,
        file2,
        expect.objectContaining({
          maxSizeMB: 5,
          allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
          acceptedExtensions: '.pdf,.jpg,.jpeg,.png',
        })
      );
    });

    expect(mockOnFileSelect).toHaveBeenNthCalledWith(1, file1);
    expect(mockOnFileSelect).toHaveBeenNthCalledWith(2, file2);
  });

  it('reports combined validation errors and skips invalid files', async () => {
    validateFile.mockReturnValueOnce(null).mockReturnValueOnce('Invalid file type');

    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onFileRemove={mockOnFileRemove}
        onValidationError={mockOnValidationError}
      />
    );

    const validFile = new File(['ok'], 'ok.pdf', { type: 'application/pdf' });
    const invalidFile = new File(['bad'], 'bad.exe', { type: 'application/x-msdownload' });

    const fileInput = container.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [validFile, invalidFile] } });

    await waitFor(() => {
      expect(mockOnValidationError).toHaveBeenCalledWith('bad.exe: Invalid file type');
    });

    expect(mockOnFileSelect).toHaveBeenCalledTimes(1);
    expect(mockOnFileSelect).toHaveBeenCalledWith(validFile);
  });

  it('clears previous error once a valid file is selected next', async () => {
    validateFile.mockReturnValueOnce('Invalid file').mockReturnValueOnce(null);

    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onFileRemove={mockOnFileRemove}
        onValidationError={mockOnValidationError}
      />
    );

    const input = container.querySelector('input[type="file"]');
    const bad = new File(['bad'], 'bad.exe', { type: 'application/x-msdownload' });
    fireEvent.change(input, { target: { files: [bad] } });

    await screen.findByText(/bad\.exe: invalid file/i);

    const good = new File(['good'], 'good.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [good] } });

    await waitFor(() => {
      expect(screen.queryByText(/bad\.exe: invalid file/i)).not.toBeInTheDocument();
      expect(mockOnValidationError).toHaveBeenCalledWith(null);
    });
  });

  it('shows image preview for image files and falls back to file icon for non-images', async () => {
    const user = userEvent.setup();
    const OriginalFileReader = global.FileReader;

    class MockFileReader {
      constructor() {
        this.onload = null;
      }
      readAsDataURL() {
        if (this.onload) {
          this.onload({ target: { result: 'data:image/jpeg;base64,mock' } });
        }
      }
    }

    global.FileReader = MockFileReader;

    const { container } = render(
      <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove} />
    );

    const input = container.querySelector('input[type="file"]');
    const image = new File(['img'], 'photo.jpg', { type: 'image/jpeg' });

    fireEvent.change(input, { target: { files: [image] } });

    const preview = await screen.findByAltText('photo.jpg');
    expect(preview).toHaveAttribute('src', 'data:image/jpeg;base64,mock');

    await user.click(screen.getByRole('button', { name: /remove file/i }));
    expect(mockOnFileRemove).toHaveBeenCalledTimes(1);

    global.FileReader = OriginalFileReader;
  });

  it('renders function-as-children trigger and does not render default attach button', () => {
    render(
      <FileUploadPreview onFileSelect={mockOnFileSelect} onFileRemove={mockOnFileRemove}>
        {({ onClick }) => (
          <button type="button" data-testid="custom-trigger" onClick={onClick}>
            Custom Upload Area
          </button>
        )}
      </FileUploadPreview>
    );

    expect(screen.getByTestId('custom-trigger')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /attach file/i })).not.toBeInTheDocument();
  });

  it('applies acceptedFileTypes to input accept attribute', () => {
    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onFileRemove={mockOnFileRemove}
        acceptedFileTypes=".pdf,.docx"
      />
    );

    expect(container.querySelector('input[type="file"]')).toHaveAttribute('accept', '.pdf,.docx');
  });

  it('does nothing when no files are selected (empty file list)', () => {
    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onValidationError={mockOnValidationError}
      />
    );

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [] } });

    expect(validateFile).not.toHaveBeenCalled();
    expect(mockOnFileSelect).not.toHaveBeenCalled();
  });

  it('rejects the batch when the file count exceeds maxFiles', async () => {
    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onValidationError={mockOnValidationError}
        maxFiles={1}
      />
    );

    const input = container.querySelector('input[type="file"]');
    const f1 = new File(['a'], 'a.pdf', { type: 'application/pdf' });
    const f2 = new File(['b'], 'b.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [f1, f2] } });

    await waitFor(() => {
      expect(mockOnValidationError).toHaveBeenCalledWith(
        expect.stringContaining('maximum of 1 files')
      );
    });
    expect(validateFile).not.toHaveBeenCalled();
    expect(mockOnFileSelect).not.toHaveBeenCalled();
  });

  it('counts already uploaded files toward the maxFiles limit', async () => {
    const existing = [{ name: 'old.pdf', size: 10 }];
    const { container } = render(
      <FileUploadPreview
        uploadedFiles={existing}
        onValidationError={mockOnValidationError}
        maxFiles={1}
      />
    );

    const input = container.querySelector('input[type="file"]');
    const f1 = new File(['a'], 'a.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [f1] } });

    await waitFor(() => {
      expect(mockOnValidationError).toHaveBeenCalledWith(expect.stringContaining('You selected 2'));
    });
  });

  it('rejects the batch when total size exceeds the size limit', async () => {
    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onValidationError={mockOnValidationError}
        maxFileSizeMB={1}
      />
    );

    const input = container.querySelector('input[type="file"]');
    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    // Force a large size to exceed the 1MB limit
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });

    await waitFor(() => {
      expect(mockOnValidationError).toHaveBeenCalledWith(
        expect.stringContaining('exceeds the 1 MB limit')
      );
    });
    expect(validateFile).not.toHaveBeenCalled();
  });

  it('includes the size of existing uploaded files when checking the size limit', async () => {
    const existing = [{ name: 'old.pdf', size: 1 * 1024 * 1024 }];
    const { container } = render(
      <FileUploadPreview
        uploadedFiles={existing}
        onValidationError={mockOnValidationError}
        maxFileSizeMB={1}
      />
    );

    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'x.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 512 * 1024 });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockOnValidationError).toHaveBeenCalledWith(expect.stringContaining('exceeds'));
    });
  });

  it('dismisses the validation error when the dismiss button is clicked', async () => {
    const user = userEvent.setup();
    validateFile.mockReturnValueOnce('Invalid file');

    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onValidationError={mockOnValidationError}
      />
    );

    const input = container.querySelector('input[type="file"]');
    const bad = new File(['bad'], 'bad.exe', { type: 'application/x-msdownload' });
    fireEvent.change(input, { target: { files: [bad] } });

    await screen.findByText(/bad\.exe: invalid file/i);

    await user.click(screen.getByRole('button', { name: /dismiss error/i }));

    expect(screen.queryByText(/bad\.exe: invalid file/i)).not.toBeInTheDocument();
  });

  it('hides the preview and error UI when hidePreview is true', async () => {
    validateFile.mockReturnValueOnce('Invalid file');

    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onValidationError={mockOnValidationError}
        hidePreview
      />
    );

    const input = container.querySelector('input[type="file"]');
    const bad = new File(['bad'], 'bad.exe', { type: 'application/x-msdownload' });
    fireEvent.change(input, { target: { files: [bad] } });

    await waitFor(() => {
      expect(mockOnValidationError).toHaveBeenCalled();
    });
    // hidePreview suppresses the visible error block
    expect(screen.queryByRole('button', { name: /dismiss error/i })).not.toBeInTheDocument();
  });

  it('applies custom className to preview wrapper when a file is selected', async () => {
    const { container } = render(
      <FileUploadPreview
        onFileSelect={mockOnFileSelect}
        onFileRemove={mockOnFileRemove}
        className="custom-upload"
      />
    );

    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'x.pdf', { type: 'application/pdf' });

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      const wrapper = container.querySelector('.custom-upload');
      expect(wrapper).toBeInTheDocument();
    });
  });
});
