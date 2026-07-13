import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DeleteNotebookDialog } from '../DeleteNotebookDialog';

vi.mock('@/services/apiService', () => ({
  deleteNotebook: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children, onOpenChange }) =>
    open ? (
      <div data-testid="dialog" data-onchange={onOpenChange}>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogFooter: ({ children }) => <div>{children}</div>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...props }) => (
    <button onClick={onClick} disabled={disabled} {...props}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ value, onChange, onKeyDown, placeholder }) => (
    <input value={value} onChange={onChange} onKeyDown={onKeyDown} placeholder={placeholder} />
  ),
}));

import { deleteNotebook } from '@/services/apiService';
import { toast } from 'sonner';

const defaultProps = {
  open: true,
  onOpenChange: vi.fn(),
  notebookName: 'my-notebook',
  onDeleted: vi.fn(),
};

describe('DeleteNotebookDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when open is false', () => {
    render(<DeleteNotebookDialog {...defaultProps} open={false} />);
    expect(screen.queryByText('Delete Notebook')).not.toBeInTheDocument();
  });

  it('renders dialog with title and description', () => {
    render(<DeleteNotebookDialog {...defaultProps} />);
    expect(screen.getByText('Delete Notebook')).toBeInTheDocument();
    expect(screen.getByText('my-notebook')).toBeInTheDocument();
  });

  it('renders confirmation input with placeholder', () => {
    render(<DeleteNotebookDialog {...defaultProps} />);
    expect(screen.getByPlaceholderText('delete')).toBeInTheDocument();
  });

  it('delete button is disabled when confirm text is not "delete"', () => {
    render(<DeleteNotebookDialog {...defaultProps} />);
    const deleteBtn = screen.getByText('Delete');
    expect(deleteBtn).toBeDisabled();
  });

  it('delete button is enabled when confirm text is "delete"', () => {
    render(<DeleteNotebookDialog {...defaultProps} />);
    fireEvent.change(screen.getByPlaceholderText('delete'), { target: { value: 'delete' } });
    expect(screen.getByText('Delete')).not.toBeDisabled();
  });

  it('calls deleteNotebook and onDeleted on successful delete', async () => {
    deleteNotebook.mockResolvedValue({});
    render(<DeleteNotebookDialog {...defaultProps} />);
    fireEvent.change(screen.getByPlaceholderText('delete'), { target: { value: 'delete' } });
    fireEvent.click(screen.getByText('Delete'));

    await waitFor(() => {
      expect(deleteNotebook).toHaveBeenCalledWith('my-notebook');
    });
    expect(toast.success).toHaveBeenCalledWith('Deleted "my-notebook"');
    expect(defaultProps.onDeleted).toHaveBeenCalled();
    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows error toast on delete failure', async () => {
    deleteNotebook.mockRejectedValue({ response: { data: { detail: 'Not found' } } });
    render(<DeleteNotebookDialog {...defaultProps} />);
    fireEvent.change(screen.getByPlaceholderText('delete'), { target: { value: 'delete' } });
    fireEvent.click(screen.getByText('Delete'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Not found');
    });
  });

  it('shows generic error when no detail in response', async () => {
    deleteNotebook.mockRejectedValue(new Error('fail'));
    render(<DeleteNotebookDialog {...defaultProps} />);
    fireEvent.change(screen.getByPlaceholderText('delete'), { target: { value: 'delete' } });
    fireEvent.click(screen.getByText('Delete'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Delete failed');
    });
  });

  it('shows "Deleting…" while delete is in progress', async () => {
    let resolve;
    deleteNotebook.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        })
    );
    render(<DeleteNotebookDialog {...defaultProps} />);
    fireEvent.change(screen.getByPlaceholderText('delete'), { target: { value: 'delete' } });
    fireEvent.click(screen.getByText('Delete'));

    expect(await screen.findByText('Deleting…')).toBeInTheDocument();
    resolve({});
  });

  it('calls handleDelete on Enter key in input', async () => {
    deleteNotebook.mockResolvedValue({});
    render(<DeleteNotebookDialog {...defaultProps} />);
    const input = screen.getByPlaceholderText('delete');
    fireEvent.change(input, { target: { value: 'delete' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(deleteNotebook).toHaveBeenCalled();
    });
  });

  it('does not call deleteNotebook on Enter when not confirmed', () => {
    render(<DeleteNotebookDialog {...defaultProps} />);
    const input = screen.getByPlaceholderText('delete');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(deleteNotebook).not.toHaveBeenCalled();
  });

  it('calls onOpenChange(false) when Cancel is clicked', () => {
    render(<DeleteNotebookDialog {...defaultProps} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
  });
});
