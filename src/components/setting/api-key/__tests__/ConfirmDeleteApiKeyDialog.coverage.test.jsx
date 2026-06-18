import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ConfirmDeleteApiKeyDialog from '../ConfirmDeleteApiKeyDialog';

// Hoisted mocks so vi.mock factories can reference them.
const mocks = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  deleteProviderKey: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  deleteProviderKey: (...args) => mocks.deleteProviderKey(...args),
}));

// Lightweight UI stubs so we exercise the component logic directly.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('lucide-react', () => ({
  AlertTriangle: (props) => <svg data-testid="alert-triangle" {...props} />,
  Loader2: (props) => <svg data-testid="loader" {...props} />,
}));

const setup = (override = {}) => {
  const props = {
    open: true,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    apiKeyName: 'api-key-1',
    ...override,
  };
  const utils = render(<ConfirmDeleteApiKeyDialog {...props} />);
  return { ...utils, props };
};

describe('ConfirmDeleteApiKeyDialog coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteProviderKey.mockResolvedValue({});
  });

  it('does not render dialog contents when closed', () => {
    setup({ open: false });
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Delete Provider API Key?')).not.toBeInTheDocument();
  });

  it('renders static structure and disables Confirm Delete until DELETE is typed', () => {
    setup();

    expect(screen.getByText('Confirmation')).toBeInTheDocument();
    expect(screen.getByText('Delete Provider API Key?')).toBeInTheDocument();
    expect(screen.getByText('Remove all permissions')).toBeInTheDocument();
    expect(screen.getByText('Disable provider access')).toBeInTheDocument();
    expect(screen.getByText('Cannot be undone')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Confirm Delete/i });
    expect(confirmBtn).toBeDisabled();
  });

  it('enables Confirm Delete with case-insensitive / whitespace-padded input', () => {
    setup();
    const confirmBtn = screen.getByRole('button', { name: /Confirm Delete/i });

    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: '  delete  ' } });
    expect(confirmBtn).not.toBeDisabled();
  });

  it('keeps Confirm Delete disabled for non-matching text', () => {
    setup();
    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: 'remove' } });
    expect(screen.getByRole('button', { name: /Confirm Delete/i })).toBeDisabled();
  });

  it('Cancel button calls onClose', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('confirms delete: calls service, shows success toast, fires callbacks and clears input', async () => {
    const { props } = setup();

    const input = screen.getByPlaceholderText('DELETE');
    fireEvent.change(input, { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(mocks.deleteProviderKey).toHaveBeenCalledWith('api-key-1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('API key deleted successfully');
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
    // Input cleared after successful delete.
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('handles delete failure: shows error toast and does not call confirm callbacks', async () => {
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.deleteProviderKey.mockRejectedValueOnce(new Error('boom'));

    const { props } = setup();
    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to delete API key');
    });
    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(consoleErr).toHaveBeenCalled();
    consoleErr.mockRestore();
  });

  it('shows loading state and disables buttons while deleting', async () => {
    let resolveDelete;
    mocks.deleteProviderKey.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDelete = resolve;
      })
    );

    setup();
    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    // Loading branch rendered.
    await waitFor(() => {
      expect(screen.getByText(/Deleting/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeDisabled();

    resolveDelete({});
    await waitFor(() => {
      expect(screen.queryByText(/Deleting/i)).not.toBeInTheDocument();
    });
  });

  it('does not throw when optional callbacks are omitted on success', async () => {
    render(
      <ConfirmDeleteApiKeyDialog
        open
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        apiKeyName={undefined}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(mocks.deleteProviderKey).toHaveBeenCalledWith(undefined);
    });
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });
});
