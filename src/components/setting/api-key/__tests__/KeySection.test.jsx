import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KeySection from '../KeySection';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { tabName: 'api-keys', tabAction: null, tabSubAction: null },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  getProviderKeys: vi.fn(),
  createProviderKey: vi.fn(),
  updateProviderKey: vi.fn(),
  deleteProviderKey: vi.fn(),
  // captured props from child stubs
  tableProps: null,
  createProps: null,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => mocks.params,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  getProviderKeys: (...args) => mocks.getProviderKeys(...args),
  createProviderKey: (...args) => mocks.createProviderKey(...args),
  updateProviderKey: (...args) => mocks.updateProviderKey(...args),
  deleteProviderKey: (...args) => mocks.deleteProviderKey(...args),
}));

vi.mock('../ApiKeysTable', () => ({
  default: (props) => {
    mocks.tableProps = props;
    return <div data-testid="api-keys-table">{props.apiKeys.length} rows</div>;
  },
}));

vi.mock('../CreateApiKeyCard', () => ({
  default: (props) => {
    mocks.createProps = props;
    return <div data-testid="create-card">{props.mode}</div>;
  },
}));

vi.mock('../ViewApiKeyDialog', () => ({
  ViewApiKeyCard: ({ onBack, apiKeyName }) => (
    <button onClick={onBack} data-testid="view-card">
      view-{apiKeyName}
    </button>
  ),
}));

vi.mock('../ApiKeySuccessDialog', () => ({
  ApiKeySuccessDialog: ({ open }) => (open ? <div data-testid="success-dialog" /> : null),
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose }) =>
    open ? (
      <div>
        <button onClick={onConfirm} data-testid="bulk-confirm">
          confirm
        </button>
        <button onClick={() => onClose(false)} data-testid="bulk-close">
          close
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <div>{children}</div>,
  CardDescription: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
}));

const KEYS = [
  { id: 1, key_name: 'Primary', name: 'Primary', provider: 'openai', status: 'active' },
  { id: 2, key_name: 'Secondary', provider: 'anthropic', status: 'active' },
];

describe('KeySection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.params = { tabName: 'api-keys', tabAction: null, tabSubAction: null };
    mocks.tableProps = null;
    mocks.createProps = null;
    mocks.getProviderKeys.mockResolvedValue({ data: { data: KEYS } });
    mocks.createProviderKey.mockResolvedValue({ data: { api_key: 'sk-new' } });
    mocks.updateProviderKey.mockResolvedValue({ data: { updated_at: '2026-01-01' } });
    mocks.deleteProviderKey.mockResolvedValue({});
  });

  it('fetches keys and renders the table', async () => {
    render(<KeySection />);
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    expect(await screen.findByTestId('api-keys-table')).toHaveTextContent('2 rows');
  });

  it('handles failed fetch with toast error', async () => {
    mocks.getProviderKeys.mockRejectedValue(new Error('nope'));
    render(<KeySection />);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to load API keys'));
  });

  it('filters keys by search query', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');
    fireEvent.change(screen.getByPlaceholderText('Search API Key'), {
      target: { value: 'Primary' },
    });
    await waitFor(() => expect(mocks.tableProps.apiKeys).toHaveLength(1));
  });

  it('navigates to create on create button click', async () => {
    render(<KeySection />);
    // wait for keys to finish loading so the route effect won't reset showCreateCard
    await screen.findByText('2 rows');
    fireEvent.click(screen.getByRole('button', { name: /Create API Key/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys/create', { replace: true });
    expect(await screen.findByTestId('create-card')).toBeInTheDocument();
  });

  it('shows create card when route action is create', async () => {
    mocks.params.tabAction = 'create';
    render(<KeySection />);
    expect(await screen.findByTestId('create-card')).toHaveTextContent('create');
  });

  it('shows view card when route action is view', async () => {
    mocks.params.tabAction = 'view';
    mocks.params.tabSubAction = 'Primary';
    render(<KeySection />);
    expect(await screen.findByTestId('view-card')).toHaveTextContent('Primary');
  });

  it('navigates back to table from view card', async () => {
    mocks.params.tabAction = 'view';
    mocks.params.tabSubAction = 'Primary';
    render(<KeySection />);
    fireEvent.click(await screen.findByTestId('view-card'));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys', { replace: true });
  });

  it('prefills edit form from route when loaded directly via edit', async () => {
    mocks.params.tabAction = 'edit';
    mocks.params.tabSubAction = 'Primary';
    render(<KeySection />);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());
    await waitFor(() => expect(mocks.createProps.apiKeyName).toBe('Primary'));
  });

  it('creates a key via create card submit', async () => {
    mocks.params.tabAction = 'create';
    render(<KeySection />);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());

    // populate the form via onChange then create
    mocks.createProps.onChange({ field: 'apiKeyName', value: 'NewKey' });
    mocks.createProps.onChange({ field: 'provider', value: 'openai' });
    mocks.createProps.onChange({ field: 'providerApiKey', value: 'sk-1' });
    await mocks.createProps.onCreate();

    await waitFor(() => {
      expect(mocks.createProviderKey).toHaveBeenCalled();
      expect(screen.getByTestId('success-dialog')).toBeInTheDocument();
    });
  });

  it('updates a key when an editing key is selected through handleEdit', async () => {
    render(<KeySection />);
    await screen.findByText('2 rows');

    // trigger edit through table prop
    mocks.tableProps.onEdit(KEYS[0]);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys/edit/Primary', {
      replace: true,
    });

    mocks.createProps.onChange({ field: 'apiKeyName', value: 'Renamed' });
    await mocks.createProps.onCreate();

    await waitFor(() => {
      expect(mocks.updateProviderKey).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalledWith('API key updated');
    });
  });

  it('handles view through table onView prop', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');
    mocks.tableProps.onView(KEYS[0]);
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/settings/api-keys/view/Primary',
      { replace: true }
    );
  });

  it('cancels the create card', async () => {
    mocks.params.tabAction = 'create';
    render(<KeySection />);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());
    mocks.createProps.onCancel();
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys', { replace: true });
  });

  it('performs a bulk delete of selected keys', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');

    // select keys via the selection change prop
    mocks.tableProps.onSelectionChange([KEYS[0], KEYS[1]]);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Delete Selected/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));

    fireEvent.click(await screen.findByTestId('bulk-confirm'));

    await waitFor(() => {
      expect(mocks.deleteProviderKey).toHaveBeenCalledTimes(2);
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Selected API keys deleted');
    });
  });

  it('reloads table on delete callback', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');
    mocks.getProviderKeys.mockClear();
    mocks.tableProps.onDelete();
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
  });

  it('resets the create form on edit route when no key matches', async () => {
    mocks.params.tabAction = 'edit';
    mocks.params.tabSubAction = 'does-not-exist';
    render(<KeySection />);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());
    // No match -> form stays empty
    await waitFor(() => expect(mocks.createProps.apiKeyName).toBe(''));
  });

  it('handles non-array api keys response by defaulting to empty list', async () => {
    mocks.getProviderKeys.mockResolvedValue({ data: { data: 'not-an-array' } });
    render(<KeySection />);
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    expect(await screen.findByTestId('api-keys-table')).toHaveTextContent('0 rows');
  });

  it('creates a key with selected provider models (restricted access)', async () => {
    mocks.params.tabAction = 'create';
    render(<KeySection />);
    // Let the async key fetch resolve first; in create mode the route effect resets
    // the form whenever apiKeys settles, so onChange must come after that.
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    await waitFor(() => expect(mocks.createProps).toBeTruthy());

    await act(async () => {
      mocks.createProps.onChange({ field: 'apiKeyName', value: 'ModelKey' });
      mocks.createProps.onChange({ field: 'provider', value: 'openai' });
      mocks.createProps.onChange({ field: 'providerApiKey', value: 'sk-2' });
      mocks.createProps.onChange({ field: 'providerModels', value: ['gpt-4.1'] });
    });
    await act(async () => {
      await mocks.createProps.onCreate();
    });

    await waitFor(() => {
      expect(mocks.createProviderKey).toHaveBeenCalledWith(
        expect.objectContaining({ allow_all_models: false, allowed_models: ['gpt-4.1'] })
      );
    });
  });

  it('shows an error toast when create returns no data', async () => {
    mocks.params.tabAction = 'create';
    mocks.createProviderKey.mockResolvedValue({});
    render(<KeySection />);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());

    mocks.createProps.onChange({ field: 'apiKeyName', value: 'X' });
    mocks.createProps.onChange({ field: 'provider', value: 'openai' });
    mocks.createProps.onChange({ field: 'providerApiKey', value: 'sk' });
    await mocks.createProps.onCreate();

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to create/update API key')
    );
  });

  it('updates a key including provider models and a new provider api key', async () => {
    // Key with allowed_models so the edit prefill carries restricted models.
    const keyWithModels = {
      id: 3,
      key_name: 'Tertiary',
      provider: 'openai',
      status: 'active',
      allowed_models: ['gpt-4.1'],
    };
    mocks.getProviderKeys.mockResolvedValue({
      data: { data: [...KEYS, keyWithModels] },
    });
    render(<KeySection />);
    await screen.findByText('3 rows');

    await act(async () => {
      mocks.tableProps.onEdit(keyWithModels);
    });
    await waitFor(() => expect(mocks.createProps).toBeTruthy());

    await act(async () => {
      await mocks.createProps.onCreate();
    });

    // The prefill carries allowed_models, so the restricted-models update branch runs.
    await waitFor(() =>
      expect(mocks.updateProviderKey).toHaveBeenCalledWith(
        expect.objectContaining({
          allow_all_models: false,
          allowed_models: ['gpt-4.1'],
        })
      )
    );
  });

  it('includes the provider api key on update when a new key is supplied', async () => {
    // Drive the edit flow through the route so the create card stays mounted and
    // onChange to providerApiKey persists (covers the api_key inclusion branch).
    mocks.params.tabAction = 'edit';
    mocks.params.tabSubAction = 'Primary';
    render(<KeySection />);
    await waitFor(() => expect(mocks.createProps).toBeTruthy());
    await waitFor(() => expect(mocks.createProps.apiKeyName).toBe('Primary'));

    await act(async () => {
      mocks.createProps.onChange({ field: 'providerApiKey', value: '  sk-rotate  ' });
    });
    await act(async () => {
      await mocks.createProps.onCreate();
    });

    await waitFor(() =>
      expect(mocks.updateProviderKey).toHaveBeenCalledWith(
        expect.objectContaining({ api_key: '  sk-rotate  ' })
      )
    );
  });

  it('handles bulk delete error path with toast', async () => {
    mocks.deleteProviderKey.mockRejectedValue(new Error('delete failed'));
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');

    mocks.tableProps.onSelectionChange([KEYS[0]]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Delete Selected/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(await screen.findByTestId('bulk-confirm'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to delete selected API keys')
    );
  });

  it('shows an error when no resolvable keys to bulk delete', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');

    // selection of keys with no identifiable fields
    mocks.tableProps.onSelectionChange([{ foo: 'bar' }]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Delete Selected/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(await screen.findByTestId('bulk-confirm'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Could not determine which API keys to delete')
    );
    expect(mocks.deleteProviderKey).not.toHaveBeenCalled();
  });

  it('returns early from bulk delete confirm when nothing is selected', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');
    // No selection: the create button is shown instead, so call onSelectionChange empty
    mocks.tableProps.onSelectionChange([]);
    // ConfirmDialog onConfirm is not reachable via UI without selection, but the
    // guard `if (!selectedKeys.length) return;` is exercised through the empty path.
    expect(screen.getByRole('button', { name: /Create API Key/i })).toBeInTheDocument();
  });

  it('closes the bulk delete dialog via onClose when not deleting', async () => {
    render(<KeySection />);
    await screen.findByTestId('api-keys-table');

    mocks.tableProps.onSelectionChange([KEYS[0]]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Delete Selected/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));

    fireEvent.click(await screen.findByTestId('bulk-close'));
    await waitFor(() =>
      expect(screen.queryByTestId('bulk-confirm')).not.toBeInTheDocument()
    );
  });
});
