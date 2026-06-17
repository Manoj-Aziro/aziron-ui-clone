import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Vaults from '../Vaults';

const mocks = vi.hoisted(() => ({
  t: vi.fn((key, vars) => (vars?.key ? `${key}:${vars.key}` : key)),
  getVaults: vi.fn(),
  deleteVault: vi.fn(),
  invalidateVaultCache: vi.fn(),
  toastError: vi.fn(),
  createDialogProps: null,
  confirmDialogProps: null,
  tableProps: null,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('@/services/apiService', () => ({
  getVaults: (...args) => mocks.getVaults(...args),
  deleteVault: (...args) => mocks.deleteVault(...args),
}));

vi.mock('@/hooks/use-vault-value', () => ({
  invalidateVaultCache: (...args) => mocks.invalidateVaultCache(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/components/EmptyState', () => ({
  EmptyState: ({ title, buttonLabel, onButtonClick }) => (
    <div>
      <div>{title}</div>
      <button onClick={onButtonClick}>{buttonLabel}</button>
    </div>
  ),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

vi.mock('@/components/vault/CreateVaultDialog', () => ({
  CreateVaultDialog: (props) => {
    mocks.createDialogProps = props;
    return <div data-testid="create-dialog">CreateDialog:{String(props.open)}</div>;
  },
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: (props) => {
    mocks.confirmDialogProps = props;
    return (
      <div>
        <div data-testid="confirm-open">{String(props.open)}</div>
        <button onClick={() => props.onConfirm()}>ConfirmDelete</button>
        <button onClick={() => props.onClose(false)}>CloseDelete</button>
      </div>
    );
  },
}));

vi.mock('@/components/vault', () => ({
  VaultTable: (props) => {
    mocks.tableProps = props;
    return (
      <div data-testid="vault-table">
        <div>count:{props.vaults.length}</div>
        <button onClick={() => props.onEdit?.({ key: 'A', value: '***' })}>EditA</button>
        <button onClick={() => props.onDelete?.({ key: 'A' })}>DeleteA</button>
      </div>
    );
  },
}));

vi.mock('@/assets/svg/noDataFound.svg', () => ({ default: 'empty.svg' }));

describe('Vaults page', () => {
  beforeEach(() => {
    mocks.getVaults.mockReset();
    mocks.deleteVault.mockReset();
    mocks.invalidateVaultCache.mockReset();
    mocks.toastError.mockReset();
    mocks.createDialogProps = null;
    mocks.confirmDialogProps = null;
    mocks.tableProps = null;
  });

  it('loads vaults and renders table when data exists', async () => {
    mocks.getVaults.mockResolvedValue({
      data: {
        data: {
          env_variables: [{ key: 'A', value: '1' }],
        },
      },
    });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByTestId('vault-table')).toBeInTheDocument();
    });

    expect(screen.getByText('count:1')).toBeInTheDocument();
  });

  it('renders empty state when no secrets are returned', async () => {
    mocks.getVaults.mockResolvedValue({
      data: {
        data: {
          env_variables: [],
        },
      },
    });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByText('emptyTitle')).toBeInTheDocument();
      expect(screen.getByText('emptyButtonLabel')).toBeInTheDocument();
    });
  });

  it('opens create vault dialog from header and empty state', async () => {
    const user = userEvent.setup();
    mocks.getVaults.mockResolvedValue({ data: { data: { env_variables: [] } } });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByText('emptyButtonLabel')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'addSecretButton' }));
    expect(mocks.createDialogProps.open).toBe(true);

    await user.click(screen.getByRole('button', { name: 'emptyButtonLabel' }));
    expect(mocks.createDialogProps.open).toBe(true);
  });

  it('opens edit mode from table callback and sets edit values', async () => {
    const user = userEvent.setup();
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A', value: '1', label: 'A label' }] } },
    });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByTestId('vault-table')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'EditA' }));

    expect(mocks.createDialogProps.open).toBe(true);
    expect(mocks.createDialogProps.editKey).toBe('A');
    expect(mocks.createDialogProps.editVault).toEqual({ key: 'A', value: '***', label: 'A label' });
  });

  it('handles delete flow success and removes secret', async () => {
    const user = userEvent.setup();
    mocks.getVaults.mockResolvedValue({
      data: {
        data: {
          env_variables: [
            { key: 'A', value: '1' },
            { key: 'B', value: '2' },
          ],
        },
      },
    });
    mocks.deleteVault.mockResolvedValue({});

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByText('count:2')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'DeleteA' }));
    expect(screen.getByTestId('confirm-open')).toHaveTextContent('true');

    await user.click(screen.getByRole('button', { name: 'ConfirmDelete' }));

    await waitFor(() => {
      expect(mocks.deleteVault).toHaveBeenCalledWith('A');
      expect(mocks.invalidateVaultCache).toHaveBeenCalledWith('A');
      expect(screen.getByText('count:1')).toBeInTheDocument();
    });
  });

  it('shows delete error toast when api call fails', async () => {
    const user = userEvent.setup();
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A', value: '1' }] } },
    });
    mocks.deleteVault.mockRejectedValue(new Error('oops'));

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByText('count:1')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'DeleteA' }));
    await user.click(screen.getByRole('button', { name: 'ConfirmDelete' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('deleteErrorToast');
    });
  });

  it('merges or appends secret in onSecretCreated callback', async () => {
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A', value: '1' }] } },
    });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByText('count:1')).toBeInTheDocument();
    });

    mocks.createDialogProps.onSecretCreated({ key: 'A', value: 'new' });
    await waitFor(() => {
      expect(screen.getByText('count:1')).toBeInTheDocument();
    });

    mocks.createDialogProps.onSecretCreated({ key: 'B', value: '2' });
    await waitFor(() => {
      expect(screen.getByText('count:2')).toBeInTheDocument();
    });
  });

  it('logs an error and shows empty state when fetching vaults fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getVaults.mockRejectedValue(new Error('boom'));

    render(<Vaults />);

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith('Failed to fetch secrets:', expect.any(Error));
      expect(screen.getByText('emptyTitle')).toBeInTheDocument();
    });
    errorSpy.mockRestore();
  });

  it('falls back to an empty list when the response is not an array', async () => {
    mocks.getVaults.mockResolvedValue({ data: { data: { env_variables: null } } });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByText('emptyTitle')).toBeInTheDocument();
    });
  });

  it('uses the edit value directly when the key is not in local state', async () => {
    const user = userEvent.setup();
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'OTHER', value: 'x' }] } },
    });

    render(<Vaults />);

    await waitFor(() => {
      expect(screen.getByTestId('vault-table')).toBeInTheDocument();
    });

    // table EditA fires with key 'A' which is not in [OTHER]
    await user.click(screen.getByRole('button', { name: 'EditA' }));

    expect(mocks.createDialogProps.editVault).toEqual({ key: 'A', value: '***' });
  });

  it('closing the create dialog clears edit state', async () => {
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A', value: '1' }] } },
    });

    render(<Vaults />);

    await waitFor(() => expect(mocks.createDialogProps).toBeTruthy());

    const { act } = await import('@testing-library/react');
    act(() => {
      mocks.createDialogProps.onOpenChange(false);
    });

    expect(mocks.createDialogProps.editKey).toBeNull();
    expect(mocks.createDialogProps.editVault).toBeNull();
  });

  it('closing the confirm dialog resets the delete state', async () => {
    const user = userEvent.setup();
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A', value: '1' }] } },
    });

    render(<Vaults />);

    await waitFor(() => expect(screen.getByText('count:1')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'DeleteA' }));
    expect(screen.getByTestId('confirm-open')).toHaveTextContent('true');

    await user.click(screen.getByRole('button', { name: 'CloseDelete' }));
    expect(screen.getByTestId('confirm-open')).toHaveTextContent('false');
  });

  it('confirm delete is a no-op when no key is selected', async () => {
    mocks.getVaults.mockResolvedValue({
      data: { data: { env_variables: [{ key: 'A', value: '1' }] } },
    });

    render(<Vaults />);

    await waitFor(() => expect(mocks.confirmDialogProps).toBeTruthy());

    // No delete dialog opened, key is null → onConfirm returns early
    const { act } = await import('@testing-library/react');
    await act(async () => {
      await mocks.confirmDialogProps.onConfirm();
    });

    expect(mocks.deleteVault).not.toHaveBeenCalled();
  });
});
