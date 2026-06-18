import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

// Helper to create a File with a controllable size (jsdom derives size from content).
function makeFile(name, type, sizeBytes) {
  const content = sizeBytes ? 'x'.repeat(sizeBytes) : 'x';
  return new File([content], name, { type });
}

describe('FileUploadPreview (coverage complement)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    validateFile.mockReturnValue(null);
  });

  it('does nothing when no files are selected (empty file list)', () => {
    const onFileSelect = vi.fn();
    const onValidationError = vi.fn();
    const { container } = render(
      <FileUploadPreview onFileSelect={onFileSelect} onValidationError={onValidationError} />
    );

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [] } });

    expect(onFileSelect).not.toHaveBeenCalled();
    expect(onValidationError).not.toHaveBeenCalled();
    expect(validateFile).not.toHaveBeenCalled();
  });

  it('reports a max-files error including already uploaded files and notifies via callback', async () => {
    const onValidationError = vi.fn();
    const onFileSelect = vi.fn();
    // 2 already uploaded + 2 new = 4 > maxFiles(3)
    const uploadedFiles = [
      makeFile('e1.pdf', 'application/pdf', 1),
      makeFile('e2.pdf', 'application/pdf', 1),
    ];

    const { container } = render(
      <FileUploadPreview
        uploadedFiles={uploadedFiles}
        maxFiles={3}
        onFileSelect={onFileSelect}
        onValidationError={onValidationError}
      />
    );

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: {
        files: [
          makeFile('a.pdf', 'application/pdf', 1),
          makeFile('b.pdf', 'application/pdf', 1),
        ],
      },
    });

    await waitFor(() => {
      expect(onValidationError).toHaveBeenCalledWith(
        'You can upload a maximum of 3 files at once. You selected 4 files.'
      );
    });
    // Returns early: no validation of individual files, no selection.
    expect(validateFile).not.toHaveBeenCalled();
    expect(onFileSelect).not.toHaveBeenCalled();
    // Error is shown inline as well.
    expect(
      screen.getByText(/You can upload a maximum of 3 files at once/i)
    ).toBeInTheDocument();
  });

  it('shows max-files error inline even without an onValidationError callback', async () => {
    const { container } = render(<FileUploadPreview maxFiles={1} />);

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: {
        files: [
          makeFile('a.pdf', 'application/pdf', 1),
          makeFile('b.pdf', 'application/pdf', 1),
        ],
      },
    });

    await screen.findByText(/You can upload a maximum of 1 files at once/i);
    expect(validateFile).not.toHaveBeenCalled();
  });

  it('reports a total-size error that accounts for existing uploaded files', async () => {
    const onValidationError = vi.fn();
    const onFileSelect = vi.fn();
    // maxFileSizeMB = 1 -> 1 MB = 1048576 bytes.
    // existing file ~ 600KB, new file ~ 600KB => over 1MB.
    const uploadedFiles = [makeFile('big-existing.pdf', 'application/pdf', 600 * 1024)];

    const { container } = render(
      <FileUploadPreview
        uploadedFiles={uploadedFiles}
        maxFileSizeMB={1}
        onFileSelect={onFileSelect}
        onValidationError={onValidationError}
      />
    );

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [makeFile('big-new.pdf', 'application/pdf', 600 * 1024)] },
    });

    await waitFor(() => {
      expect(onValidationError).toHaveBeenCalledWith(
        expect.stringContaining('exceeds the 1 MB limit')
      );
    });
    expect(validateFile).not.toHaveBeenCalled();
    expect(onFileSelect).not.toHaveBeenCalled();
  });

  it('shows total-size error inline even without an onValidationError callback', async () => {
    const { container } = render(<FileUploadPreview maxFileSizeMB={1} />);

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [makeFile('huge.pdf', 'application/pdf', 1.5 * 1024 * 1024)] },
    });

    await screen.findByText(/exceeds the 1 MB limit/i);
    expect(validateFile).not.toHaveBeenCalled();
  });

  it('dismisses the inline validation error when the dismiss button is clicked', async () => {
    validateFile.mockReturnValue('Invalid file type');

    const { container } = render(<FileUploadPreview />);

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [makeFile('bad.exe', 'application/x-msdownload', 1)] },
    });

    await screen.findByText(/bad\.exe: Invalid file type/i);

    fireEvent.click(screen.getByRole('button', { name: /dismiss error/i }));

    await waitFor(() => {
      expect(screen.queryByText(/bad\.exe: Invalid file type/i)).not.toBeInTheDocument();
    });
  });

  it('hides the inline validation error display when hidePreview is true', async () => {
    const onValidationError = vi.fn();
    validateFile.mockReturnValue('Invalid file type');

    const { container } = render(
      <FileUploadPreview hidePreview onValidationError={onValidationError} />
    );

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [makeFile('bad.exe', 'application/x-msdownload', 1)] },
    });

    // The callback still fires, but nothing is rendered inline.
    await waitFor(() => {
      expect(onValidationError).toHaveBeenCalledWith('bad.exe: Invalid file type');
    });
    expect(screen.queryByText(/bad\.exe: Invalid file type/i)).not.toBeInTheDocument();
  });

  it('does not render the preview block when hidePreview is true even with a valid file', async () => {
    const { container } = render(<FileUploadPreview hidePreview />);

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [makeFile('doc.pdf', 'application/pdf', 1)] },
    });

    await waitFor(() => {
      expect(validateFile).toHaveBeenCalled();
    });
    expect(screen.queryByRole('button', { name: /remove file/i })).not.toBeInTheDocument();
  });

  it('clears local error/state without an onValidationError callback on a later valid file', async () => {
    validateFile.mockReturnValueOnce('Invalid file').mockReturnValueOnce(null);

    const { container } = render(<FileUploadPreview />);
    const input = container.querySelector('input[type="file"]');

    fireEvent.change(input, {
      target: { files: [makeFile('bad.exe', 'application/x-msdownload', 1)] },
    });
    await screen.findByText(/bad\.exe: Invalid file/i);

    fireEvent.change(input, {
      target: { files: [makeFile('good.pdf', 'application/pdf', 1)] },
    });

    await waitFor(() => {
      expect(screen.queryByText(/bad\.exe: Invalid file/i)).not.toBeInTheDocument();
    });
  });

  it('triggers the native file input click via the children render-prop when not disabled', () => {
    const { container } = render(
      <FileUploadPreview>
        {({ onClick }) => (
          <button type="button" data-testid="trigger" onClick={onClick}>
            trigger
          </button>
        )}
      </FileUploadPreview>
    );

    const fileInput = container.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click');
    fireEvent.click(screen.getByTestId('trigger'));
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('selects a valid file via onFileSelect and clears error via onValidationError callback', async () => {
    const onFileSelect = vi.fn();
    const onValidationError = vi.fn();
    const { container } = render(
      <FileUploadPreview onFileSelect={onFileSelect} onValidationError={onValidationError} />
    );

    const input = container.querySelector('input[type="file"]');
    const file = makeFile('valid.pdf', 'application/pdf', 1);
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(onFileSelect).toHaveBeenCalledWith(file);
    });
    // No errors -> the clear path calls onValidationError(null).
    expect(onValidationError).toHaveBeenCalledWith(null);
  });

  it('renders an image preview via FileReader and removes it via the remove button', async () => {
    const OriginalFileReader = global.FileReader;
    class MockFileReader {
      constructor() {
        this.onload = null;
      }
      readAsDataURL() {
        if (this.onload) {
          this.onload({ target: { result: 'data:image/png;base64,xyz' } });
        }
      }
    }
    global.FileReader = MockFileReader;

    const onFileRemove = vi.fn();
    try {
      const { container } = render(<FileUploadPreview onFileRemove={onFileRemove} />);
      const input = container.querySelector('input[type="file"]');
      fireEvent.change(input, {
        target: { files: [makeFile('pic.png', 'image/png', 1)] },
      });

      const img = await screen.findByAltText('pic.png');
      expect(img).toHaveAttribute('src', 'data:image/png;base64,xyz');

      fireEvent.click(screen.getByRole('button', { name: /remove file/i }));
      expect(onFileRemove).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(screen.queryByAltText('pic.png')).not.toBeInTheDocument();
      });
    } finally {
      global.FileReader = OriginalFileReader;
    }
  });

  it('removes a non-image file preview without an onFileRemove callback', async () => {
    const { container } = render(<FileUploadPreview />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [makeFile('notes.pdf', 'application/pdf', 2048)] },
    });

    // Non-image: file icon path (no img element), size shown in KB.
    const remove = await screen.findByRole('button', { name: /remove file/i });
    expect(screen.getByText(/notes\.pdf/)).toBeInTheDocument();
    expect(screen.queryByAltText('notes.pdf')).not.toBeInTheDocument();

    fireEvent.click(remove);
    await waitFor(() => {
      expect(screen.queryByText(/notes\.pdf/)).not.toBeInTheDocument();
    });
  });

  it('passes file metadata into the children render-prop and triggers click', () => {
    const onClickSpy = vi.fn();
    const { container } = render(
      <FileUploadPreview disabled>
        {({ onClick, disabled, hasFile, file }) => (
          <button
            type="button"
            data-testid="trigger"
            data-disabled={String(disabled)}
            data-has-file={String(hasFile)}
            data-file={file ? file.name : 'none'}
            onClick={() => {
              onClick();
              onClickSpy();
            }}
          >
            trigger
          </button>
        )}
      </FileUploadPreview>
    );

    const trigger = screen.getByTestId('trigger');
    expect(trigger).toHaveAttribute('data-disabled', 'true');
    expect(trigger).toHaveAttribute('data-has-file', 'false');
    expect(trigger).toHaveAttribute('data-file', 'none');

    const fileInput = container.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click');
    fireEvent.click(trigger);
    // disabled short-circuits the native click but the children onClick still ran.
    expect(onClickSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).not.toHaveBeenCalled();
  });
});
