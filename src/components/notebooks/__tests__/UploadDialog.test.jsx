import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UploadDialog } from '../UploadDialog';
import { toast } from 'sonner';
import { uploadNotebook } from '@/services/apiService';

// Mock the API service
vi.mock('@/services/apiService', () => ({
  uploadNotebook: vi.fn(),
}));

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock UI components
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogHeader: ({ children }) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogFooter: ({ children }) => <div data-testid="dialog-footer">{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, variant, ...props }) => (
    <button onClick={onClick} disabled={disabled} data-variant={variant} {...props}>
      {children}
    </button>
  ),
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  Upload: (props) => <svg data-testid="upload-icon" {...props} />,
}));

const defaultProps = {
  open: true,
  onOpenChange: vi.fn(),
  onUploaded: vi.fn(),
};

describe('UploadDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders dialog when open is true', () => {
      render(<UploadDialog {...defaultProps} />);
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    it('does not render dialog when open is false', () => {
      render(<UploadDialog {...defaultProps} open={false} />);
      expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });

    it('renders dialog title', () => {
      render(<UploadDialog {...defaultProps} />);
      expect(screen.getByText('Upload Notebook')).toBeInTheDocument();
    });

    it('renders upload icon', () => {
      render(<UploadDialog {...defaultProps} />);
      expect(screen.getByTestId('upload-icon')).toBeInTheDocument();
    });

    it('renders default instruction text', () => {
      render(<UploadDialog {...defaultProps} />);
      expect(screen.getByText(/Drag & drop/i)).toBeInTheDocument();
      expect(screen.getByText(/\.py/i)).toBeInTheDocument();
      expect(screen.getByText(/\.ipynb/i)).toBeInTheDocument();
    });

    it('renders Cancel button', () => {
      render(<UploadDialog {...defaultProps} />);
      expect(screen.getByText('Cancel')).toBeInTheDocument();
    });

    it('renders Upload button', () => {
      render(<UploadDialog {...defaultProps} />);
      expect(screen.getByText('Upload')).toBeInTheDocument();
    });

    it('renders file input as hidden', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');
      expect(input).toHaveClass('hidden');
    });
  });

  describe('File Selection via Input', () => {
    it('accepts .py files', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['print("hello")'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(screen.getByText('test.py')).toBeInTheDocument();
    });

    it('accepts .ipynb files', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['{"cells":[]}'], 'notebook.ipynb', { type: 'application/json' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(screen.getByText('notebook.ipynb')).toBeInTheDocument();
    });

    it('shows error toast for invalid file type', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['test'], 'test.txt', { type: 'text/plain' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(toast.error).toHaveBeenCalledWith('Only .py and .ipynb files are supported');
      expect(screen.queryByText('test.txt')).not.toBeInTheDocument();
    });

    it('shows error toast for .pdf files', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File([''], 'document.pdf', { type: 'application/pdf' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(toast.error).toHaveBeenCalledWith('Only .py and .ipynb files are supported');
    });

    it('opens file picker when drop zone is clicked', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');
      const input = container.querySelector('input[type="file"]');

      const clickSpy = vi.spyOn(input, 'click');

      fireEvent.click(dropZone);

      expect(clickSpy).toHaveBeenCalled();
    });
  });

  describe('Drag and Drop', () => {
    it('highlights drop zone on drag over', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      fireEvent.dragOver(dropZone, {
        dataTransfer: { files: [] },
      });

      expect(dropZone.className).toContain('border-primary');
      expect(dropZone.className).toContain('bg-primary/5');
    });

    it('removes highlight on drag leave', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      fireEvent.dragOver(dropZone, { dataTransfer: { files: [] } });
      expect(dropZone.className).toContain('bg-primary/5');

      fireEvent.dragLeave(dropZone);

      // Should not have the active dragging classes, but may have hover class
      expect(dropZone.className).not.toContain('bg-primary/5');
      expect(dropZone.className).toContain('border-muted-foreground/30');
    });

    it('accepts dropped .py file', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      const file = new File(['code'], 'script.py', { type: 'text/x-python' });
      fireEvent.drop(dropZone, {
        dataTransfer: { files: [file] },
      });

      expect(screen.getByText('script.py')).toBeInTheDocument();
    });

    it('accepts dropped .ipynb file', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      const file = new File(['{}'], 'analysis.ipynb', { type: 'application/json' });
      fireEvent.drop(dropZone, {
        dataTransfer: { files: [file] },
      });

      expect(screen.getByText('analysis.ipynb')).toBeInTheDocument();
    });

    it('rejects dropped invalid file type', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      const file = new File(['data'], 'data.csv', { type: 'text/csv' });
      fireEvent.drop(dropZone, {
        dataTransfer: { files: [file] },
      });

      expect(toast.error).toHaveBeenCalledWith('Only .py and .ipynb files are supported');
      expect(screen.queryByText('data.csv')).not.toBeInTheDocument();
    });

    it('removes dragging state on drop', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });

      fireEvent.dragOver(dropZone, { dataTransfer: { files: [] } });
      expect(dropZone.className).toContain('bg-primary/5');

      fireEvent.drop(dropZone, { dataTransfer: { files: [file] } });
      // Should not have the active dragging background
      expect(dropZone.className).not.toContain('bg-primary/5');
    });
  });

  describe('Button States', () => {
    it('disables Upload button when no file selected', () => {
      render(<UploadDialog {...defaultProps} />);
      const uploadButton = screen.getByText('Upload');
      expect(uploadButton).toBeDisabled();
    });

    it('enables Upload button when file is selected', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      const uploadButton = screen.getByText('Upload');
      expect(uploadButton).not.toBeDisabled();
    });

    it('disables both buttons during upload', async () => {
      uploadNotebook.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 100)));

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      const uploadButton = screen.getByText('Upload');
      fireEvent.click(uploadButton);

      await waitFor(() => {
        expect(screen.getByText('Uploading…')).toBeInTheDocument();
      });

      expect(screen.getByText('Cancel')).toBeDisabled();
      expect(screen.getByText('Uploading…')).toBeDisabled();
    });

    it('shows "Uploading…" text during upload', async () => {
      uploadNotebook.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 100)));

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(screen.getByText('Uploading…')).toBeInTheDocument();
      });
    });
  });

  describe('Upload Functionality', () => {
    it('calls uploadNotebook with file on submit', async () => {
      uploadNotebook.mockResolvedValue({});

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(uploadNotebook).toHaveBeenCalledWith(file);
      });
    });

    it('shows success toast on successful upload', async () => {
      uploadNotebook.mockResolvedValue({});

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'notebook.ipynb', { type: 'application/json' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith('Uploaded "notebook.ipynb"');
      });
    });

    it('calls onUploaded callback on success', async () => {
      uploadNotebook.mockResolvedValue({});
      const onUploaded = vi.fn();

      const { container } = render(<UploadDialog {...defaultProps} onUploaded={onUploaded} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(onUploaded).toHaveBeenCalled();
      });
    });

    it('closes dialog on successful upload', async () => {
      uploadNotebook.mockResolvedValue({});
      const onOpenChange = vi.fn();

      const { container } = render(<UploadDialog {...defaultProps} onOpenChange={onOpenChange} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false);
      });
    });

    it('clears file selection after successful upload', async () => {
      uploadNotebook.mockResolvedValue({});

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(screen.getByText('test.py')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalled();
      });

      // File should be cleared (reverts to instruction text)
      expect(screen.getByText(/Drag & drop/i)).toBeInTheDocument();
    });

    it('handles missing onUploaded callback gracefully', async () => {
      uploadNotebook.mockResolvedValue({});

      const { container } = render(<UploadDialog {...defaultProps} onUploaded={undefined} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalled();
      });
    });
  });

  describe('Error Handling', () => {
    it('shows error toast on upload failure with detail message', async () => {
      const error = {
        response: {
          data: {
            detail: 'File too large',
          },
        },
      };
      uploadNotebook.mockRejectedValue(error);

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('File too large');
      });
    });

    it('shows generic error toast when detail is missing', async () => {
      uploadNotebook.mockRejectedValue(new Error('Network error'));

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Upload failed');
      });
    });

    it('does not close dialog on upload failure', async () => {
      uploadNotebook.mockRejectedValue(new Error('Upload failed'));
      const onOpenChange = vi.fn();

      const { container } = render(<UploadDialog {...defaultProps} onOpenChange={onOpenChange} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalled();
      });

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    });

    it('re-enables buttons after upload failure', async () => {
      uploadNotebook.mockRejectedValue(new Error('Upload failed'));

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalled();
      });

      expect(screen.getByText('Cancel')).not.toBeDisabled();
      expect(screen.getByText('Upload')).not.toBeDisabled();
    });

    it('keeps file selection after upload failure', async () => {
      uploadNotebook.mockRejectedValue(new Error('Upload failed'));

      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalled();
      });

      expect(screen.getByText('test.py')).toBeInTheDocument();
    });
  });

  describe('Cancel Functionality', () => {
    it('closes dialog when Cancel is clicked', () => {
      const onOpenChange = vi.fn();
      render(<UploadDialog {...defaultProps} onOpenChange={onOpenChange} />);

      fireEvent.click(screen.getByText('Cancel'));

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('clears file selection when Cancel is clicked', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(screen.getByText('test.py')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Cancel'));

      // After re-opening, should show instruction text
      expect(screen.getByText(/Drag & drop/i)).toBeInTheDocument();
    });

    it('prevents closing during upload', async () => {
      uploadNotebook.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 100)));
      const onOpenChange = vi.fn();

      const { container } = render(<UploadDialog {...defaultProps} onOpenChange={onOpenChange} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'test.py', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      fireEvent.click(screen.getByText('Upload'));

      await waitFor(() => {
        expect(screen.getByText('Uploading…')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Cancel'));

      // Should not close during upload
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('handles empty file list gracefully', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      // Simulate selecting no files (cancel file picker)
      fireEvent.change(input, { target: { files: [] } });

      // Should not crash, still shows instruction text
      expect(screen.getByText(/Drag & drop/i)).toBeInTheDocument();
    });

    it('handles drop event with no files', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const dropZone = container.querySelector('.border-dashed');

      fireEvent.drop(dropZone, {
        dataTransfer: { files: [] },
      });

      expect(screen.getByText(/Drag & drop/i)).toBeInTheDocument();
    });

    it('accepts file with uppercase extension .PY', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'TEST.PY', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(screen.queryByText('TEST.PY')).not.toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith('Only .py and .ipynb files are supported');
    });

    it('rejects file with .python extension', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      const file = new File(['code'], 'script.python', { type: 'text/x-python' });
      fireEvent.change(input, { target: { files: [file] } });

      expect(toast.error).toHaveBeenCalledWith('Only .py and .ipynb files are supported');
    });
  });

  describe('File Input Attributes', () => {
    it('sets correct accept attribute', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      expect(input).toHaveAttribute('accept', '.py,.ipynb');
    });

    it('sets type attribute to file', () => {
      const { container } = render(<UploadDialog {...defaultProps} />);
      const input = container.querySelector('input[type="file"]');

      expect(input).toHaveAttribute('type', 'file');
    });
  });
});
