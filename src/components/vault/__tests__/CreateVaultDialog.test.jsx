import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CreateVaultDialog } from '../CreateVaultDialog';

const mocks = vi.hoisted(() => ({
  createVault: vi.fn(),
  updateVault: vi.fn(),
  invalidateVaultCache: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  createVault: (...args) => mocks.createVault(...args),
  updateVault: (...args) => mocks.updateVault(...args),
}));

vi.mock('@/hooks/use-vault-value', () => ({
  invalidateVaultCache: (...args) => mocks.invalidateVaultCache(...args),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogTitle: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
  DialogDescription: ({ children, ...props }) => <p {...props}>{children}</p>,
  DialogFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, ...props }) => <label {...props}>{children}</label>,
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: (props) => <textarea {...props} />,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, disabled, children }) => (
    <select
      aria-label="category"
      value={value}
      onChange={(e) => onValueChange?.(e.target.value)}
      disabled={disabled}
    >
      {children}
    </select>
  ),
  SelectTrigger: ({ children }) => <>{children}</>,
  SelectValue: ({ placeholder }) => <option value="">{placeholder || 'placeholder'}</option>,
  SelectContent: ({ children }) => <>{children}</>,
  SelectItem: ({ children, value }) => <option value={value}>{children}</option>,
}));

describe('CreateVaultDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createVault.mockResolvedValue({ data: { data: { key: 'k1', value: 'v1' } } });
    mocks.updateVault.mockResolvedValue({ data: { data: { key: 'updated-key', value: 'v2' } } });
  });

  it('renders create mode defaults and category options', () => {
    render(<CreateVaultDialog open onOpenChange={vi.fn()} />);

    expect(screen.getByText('dialogTitleCreate')).toBeInTheDocument();
    expect(screen.getByLabelText('keyNameLabel')).toHaveValue('');
    expect(screen.getByLabelText('valueLabel')).toHaveValue('');

    const category = screen.getByLabelText('category');
    expect(category).toHaveValue('workspace');
    expect(screen.getByRole('option', { name: 'categoryWorkspace' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'categoryCredential' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'categoryProject' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'categoryAgent' })).toBeInTheDocument();
  });

  it('validates required fields and blocks submit until fixed', async () => {
    render(<CreateVaultDialog open onOpenChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    expect(await screen.findByText('keyNameRequired')).toBeInTheDocument();
    expect(screen.getByText('valueRequired')).toBeInTheDocument();
    expect(mocks.createVault).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('keyNameLabel'), { target: { value: 'my_key' } });
    fireEvent.change(screen.getByLabelText('valueLabel'), { target: { value: 'my_value' } });
    fireEvent.change(screen.getByLabelText('category'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    expect(await screen.findByText('secretTypeRequired')).toBeInTheDocument();
    expect(mocks.createVault).not.toHaveBeenCalled();
  });

  it('creates vault, trims fields, closes dialog, and uses onSecretCreated over onVaultCreated', async () => {
    const onOpenChange = vi.fn();
    const onSecretCreated = vi.fn();
    const onVaultCreated = vi.fn();

    render(
      <CreateVaultDialog
        open
        onOpenChange={onOpenChange}
        onSecretCreated={onSecretCreated}
        onVaultCreated={onVaultCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('keyNameLabel'), { target: { value: '  api_key  ' } });
    fireEvent.change(screen.getByLabelText('valueLabel'), { target: { value: '  token  ' } });
    fireEvent.change(screen.getByLabelText('category'), { target: { value: 'credential' } });

    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    await waitFor(() => {
      expect(mocks.createVault).toHaveBeenCalledWith({
        key: 'api_key',
        value: 'token',
        description: '',
        metadata: {},
        category: 'credential',
      });
    });

    expect(mocks.toastSuccess).toHaveBeenCalledWith('createSuccessToast');
    expect(onSecretCreated).toHaveBeenCalledWith({ key: 'k1', value: 'v1' });
    expect(onVaultCreated).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('uses payload fallback when create response has no data', async () => {
    const onSecretCreated = vi.fn();
    mocks.createVault.mockResolvedValue({ data: {} });

    render(<CreateVaultDialog open onOpenChange={vi.fn()} onSecretCreated={onSecretCreated} />);

    fireEvent.change(screen.getByLabelText('keyNameLabel'), { target: { value: 'k2' } });
    fireEvent.change(screen.getByLabelText('valueLabel'), { target: { value: 'v2' } });
    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    await waitFor(() => {
      expect(onSecretCreated).toHaveBeenCalledWith({
        key: 'k2',
        value: 'v2',
        description: '',
        metadata: {},
      });
    });
  });

  it('prefills selected text value in create mode when editVault.value exists', () => {
    render(
      <CreateVaultDialog
        open
        onOpenChange={vi.fn()}
        editVault={{ value: 'prefilled-from-selection' }}
      />
    );

    expect(screen.getByLabelText('valueLabel')).toHaveValue('prefilled-from-selection');
    expect(screen.getByLabelText('keyNameLabel')).toHaveValue('');
  });

  it('renders edit mode, disables key and category, updates vault, and invalidates cache', async () => {
    const onOpenChange = vi.fn();
    const onSecretCreated = vi.fn();

    render(
      <CreateVaultDialog
        open
        onOpenChange={onOpenChange}
        onSecretCreated={onSecretCreated}
        editKey="secret-123"
        editVault={{ key: 'existing_key', value: 'old-val', category: 'project' }}
      />
    );

    expect(screen.getByText('dialogTitleEdit')).toBeInTheDocument();
    expect(screen.getByLabelText('keyNameLabel')).toHaveValue('existing_key');
    expect(screen.getByLabelText('keyNameLabel')).toBeDisabled();
    expect(screen.getByLabelText('category')).toBeDisabled();

    fireEvent.change(screen.getByLabelText('valueLabel'), { target: { value: 'new-value' } });
    fireEvent.click(screen.getByRole('button', { name: 'updateButton' }));

    await waitFor(() => {
      expect(mocks.updateVault).toHaveBeenCalledWith('secret-123', {
        key: 'existing_key',
        value: 'new-value',
        description: '',
        metadata: {},
      });
    });

    expect(mocks.invalidateVaultCache).toHaveBeenCalledWith('secret-123');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('updateSuccessToast');
    expect(onSecretCreated).toHaveBeenCalledWith({ key: 'updated-key', value: 'v2' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows update fallback error toast when update throws without message fields', async () => {
    mocks.updateVault.mockRejectedValue({});

    render(
      <CreateVaultDialog
        open
        onOpenChange={vi.fn()}
        editKey="secret-123"
        editVault={{ key: 'existing_key', value: 'old-val', category: 'workspace' }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'updateButton' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('updateErrorToast');
    });
  });

  it('prefers response message and response error over generic error when create fails', async () => {
    mocks.createVault.mockRejectedValueOnce({
      response: { data: { message: 'server-message' } },
    });

    render(<CreateVaultDialog open onOpenChange={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('keyNameLabel'), { target: { value: 'x' } });
    fireEvent.change(screen.getByLabelText('valueLabel'), { target: { value: 'y' } });
    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('server-message');
    });

    mocks.createVault.mockRejectedValueOnce({
      response: { data: { error: 'server-error-field' } },
    });

    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('server-error-field');
    });

    mocks.createVault.mockRejectedValueOnce(new Error('native-error-message'));

    fireEvent.click(screen.getByRole('button', { name: 'addButton' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('native-error-message');
    });
  });

  it('handles cancel action by closing dialog', () => {
    const onOpenChange = vi.fn();

    render(<CreateVaultDialog open onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'cancelButton' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('supports edit fallback values and works when callbacks are omitted', async () => {
    render(
      <CreateVaultDialog
        open
        onOpenChange={undefined}
        editKey="fallback-key"
        editVault={{ key: '', value: 12345, category: '' }}
      />
    );

    expect(screen.getByLabelText('keyNameLabel')).toHaveValue('');
    expect(screen.getByLabelText('valueLabel')).toHaveValue('');
    expect(screen.getByLabelText('category')).toHaveValue('workspace');

    fireEvent.change(screen.getByLabelText('valueLabel'), { target: { value: 'updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'updateButton' }));

    await waitFor(() => {
      expect(screen.getByText('keyNameRequired')).toBeInTheDocument();
      expect(mocks.updateVault).not.toHaveBeenCalled();
    });
  });
});
