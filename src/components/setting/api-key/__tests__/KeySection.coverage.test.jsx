import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

// Lightweight UI mocks
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('lucide-react', () => ({
  Search: () => <span>search-icon</span>,
  Plus: () => <span>plus-icon</span>,
  Trash2: () => <span>trash-icon</span>,
}));

// Child component mocks that expose handlers as buttons / data so we can drive
// every code path in KeySection.
vi.mock('../ApiKeysTable', () => ({
  default: ({
    apiKeys,
    loading,
    onView,
    onEdit,
    onDelete,
    onAssignUser,
    onDisable,
    onSelectionChange,
    selectionResetKey,
  }) => (
    <div data-testid="api-keys-table" data-loading={String(loading)} data-reset={selectionResetKey}>
      <span data-testid="rows-count">{apiKeys.length}</span>
      {apiKeys.map((k) => (
        <span key={k.id ?? k.key_name ?? k.name} data-testid="row-name">
          {k.key_name || k.name}
        </span>
      ))}
      <button onClick={() => onView(apiKeys[0])}>do-view</button>
      <button onClick={() => onEdit(apiKeys[0])}>do-edit</button>
      <button onClick={() => onDelete()}>do-delete</button>
      <button onClick={() => onAssignUser()}>do-assign</button>
      <button onClick={() => onDisable()}>do-disable</button>
      <button onClick={() => onSelectionChange(apiKeys)}>select-all</button>
      <button onClick={() => onSelectionChange([])}>select-none</button>
      <button onClick={() => onSelectionChange([{ noIdentifier: true }])}>select-bad</button>
    </div>
  ),
}));

vi.mock('../ViewApiKeyDialog', () => ({
  ViewApiKeyCard: ({ apiKey, apiKeyName, onBack }) => (
    <div data-testid="view-card">
      <span data-testid="view-key-name">{apiKeyName || 'none'}</span>
      <span data-testid="view-has-key">{apiKey ? 'has-key' : 'no-key'}</span>
      <button onClick={onBack}>back-from-view</button>
    </div>
  ),
}));

vi.mock('../CreateApiKeyCard', () => ({
  default: ({
    apiKeyName,
    description,
    provider,
    mode,
    isSubmitting,
    onChange,
    onCancel,
    onCreate,
  }) => (
    <div data-testid="create-card" data-mode={mode || 'none'}>
      <span data-testid="cc-name">{apiKeyName}</span>
      <span data-testid="cc-desc">{description}</span>
      <span data-testid="cc-provider">{provider}</span>
      <span data-testid="cc-submitting">{String(isSubmitting)}</span>
      <button onClick={() => onChange({ field: 'apiKeyName', value: 'Typed Name' })}>
        cc-change
      </button>
      <button onClick={() => onChange({ field: 'providerApiKey', value: 'sk-new-secret' })}>
        cc-set-secret
      </button>
      <button
        onClick={() => onChange({ field: 'providerModels', value: ['gpt-4o', 'gpt-4o-mini'] })}
      >
        cc-set-models
      </button>
      <button onClick={onCancel}>cc-cancel</button>
      <button onClick={onCreate}>cc-create</button>
    </div>
  ),
}));

vi.mock('../ApiKeySuccessDialog', () => ({
  ApiKeySuccessDialog: ({ open, apiKeyData }) =>
    open ? (
      <div data-testid="success-dialog">{apiKeyData?.name}</div>
    ) : (
      <div data-testid="success-dialog-closed" />
    ),
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onClose, onConfirm, confirmText }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <span data-testid="confirm-text">{confirmText}</span>
        <button onClick={onConfirm}>confirm-bulk</button>
        <button onClick={() => onClose(false)}>close-bulk</button>
      </div>
    ) : null,
}));

const sampleKeys = [
  {
    id: 1,
    key_name: 'Primary',
    name: 'Primary',
    provider: 'openai',
    description: 'first key',
    allowed_models: ['gpt-4'],
    status: 'active',
  },
  {
    id: 2,
    key_name: 'Secondary',
    name: 'Secondary',
    provider: 'anthropic',
    description: 'second key',
    status: 'inactive',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params = { tabName: 'api-keys', tabAction: null, tabSubAction: null };
  mocks.getProviderKeys.mockResolvedValue({ data: { data: sampleKeys } });
  mocks.createProviderKey.mockResolvedValue({ data: { api_key: 'sk-created' } });
  mocks.updateProviderKey.mockResolvedValue({ data: { updated_at: '2026-02-02T00:00:00Z' } });
  mocks.deleteProviderKey.mockResolvedValue({});
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('KeySection - default table view', () => {
  it('fetches keys on mount and renders rows in table', async () => {
    render(<KeySection />);
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));
    expect(screen.getByText('API Key')).toBeInTheDocument();
  });

  it('filters keys by search query', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    const search = screen.getByPlaceholderText('Search API Key');
    fireEvent.change(search, { target: { value: 'second' } });

    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('1'));
    expect(screen.getByText('Secondary')).toBeInTheDocument();
  });

  it('shows toast error when fetch fails', async () => {
    mocks.getProviderKeys.mockRejectedValueOnce(new Error('boom'));
    render(<KeySection />);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to load API keys'));
  });

  it('handles non-array response data gracefully', async () => {
    mocks.getProviderKeys.mockResolvedValueOnce({ data: { data: null } });
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('0'));
  });
});

describe('KeySection - create flow', () => {
  it('Create button navigates to create route', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    fireEvent.click(screen.getByRole('button', { name: /Create API Key/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys/create', { replace: true });
  });

  it('updates form field via onChange', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'create', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    // Let the fetch settle so the route effect's resetCreateForm() has already
    // run (it re-runs once when apiKeys changes from [] to data); otherwise it
    // would clobber the typed value after we set it.
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    await Promise.resolve();

    fireEvent.click(screen.getByText('cc-change'));
    await waitFor(() => expect(screen.getByTestId('cc-name')).toHaveTextContent('Typed Name'));
  });

  it('cancels create card and navigates back', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'create', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());

    fireEvent.click(screen.getByText('cc-cancel'));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys', { replace: true });
  });

  it('submits create flow and opens success dialog', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'create', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    await Promise.resolve();

    fireEvent.click(screen.getByText('cc-change'));
    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() => expect(mocks.createProviderKey).toHaveBeenCalled());
    expect(mocks.createProviderKey.mock.calls[0][0]).toMatchObject({
      api_key_name: 'Typed Name',
      display_name: 'Typed Name',
      allow_all_models: true,
      allowed_models: [],
    });
    await waitFor(() =>
      expect(screen.getByTestId('success-dialog')).toHaveTextContent('Typed Name')
    );
  });

  it('create flow with selected models sets allow_all_models false', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'create', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    await Promise.resolve();

    fireEvent.click(screen.getByText('cc-change'));
    fireEvent.click(screen.getByText('cc-set-models'));
    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() => expect(mocks.createProviderKey).toHaveBeenCalled());
    expect(mocks.createProviderKey.mock.calls[0][0]).toMatchObject({
      allow_all_models: false,
      allowed_models: ['gpt-4o', 'gpt-4o-mini'],
    });
  });

  it('shows error toast when create returns no data', async () => {
    mocks.createProviderKey.mockResolvedValueOnce({ data: null });
    mocks.params = { tabName: 'api-keys', tabAction: 'create', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());

    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to create/update API key')
    );
  });
});

describe('KeySection - table action handlers', () => {
  it('handles view from table row', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    fireEvent.click(screen.getByText('do-view'));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys/view/Primary', {
      replace: true,
    });
    await waitFor(() => expect(screen.getByTestId('view-card')).toBeInTheDocument());
    expect(screen.getByTestId('view-has-key')).toHaveTextContent('has-key');

    // back from view returns to table
    fireEvent.click(screen.getByText('back-from-view'));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys', { replace: true });
    await waitFor(() => expect(screen.getByTestId('api-keys-table')).toBeInTheDocument());
  });

  it('handles edit from table row and navigates to edit route', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    fireEvent.click(screen.getByText('do-edit'));
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys/edit/Primary', {
      replace: true,
    });
  });

  it('handleDelete refetches keys', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));
    mocks.getProviderKeys.mockClear();

    fireEvent.click(screen.getByText('do-delete'));
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
  });

  it('no-op handlers (assign, disable) do not throw', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));
    fireEvent.click(screen.getByText('do-assign'));
    fireEvent.click(screen.getByText('do-disable'));
    expect(screen.getByTestId('api-keys-table')).toBeInTheDocument();
  });
});

describe('KeySection - edit/update submit flow', () => {
  it('submits update flow when editingKey is set (via edit route)', async () => {
    // edit route prefills form from apiKeys and sets editingKey to Primary,
    // which has allowed_models ['gpt-4'].
    mocks.params = { tabName: 'api-keys', tabAction: 'edit', tabSubAction: 'Primary' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('cc-name')).toHaveTextContent('Primary'));

    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() => expect(mocks.updateProviderKey).toHaveBeenCalled());
    const body = mocks.updateProviderKey.mock.calls[0][0];
    expect(body).toMatchObject({
      allow_all_models: false,
      allowed_models: ['gpt-4'],
      api_key_name: 'Primary',
    });
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('API key updated'));
  });

  it('update flow with no models sets allow_all_models true', async () => {
    // Secondary has no allowed_models.
    mocks.params = { tabName: 'api-keys', tabAction: 'edit', tabSubAction: 'Secondary' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('cc-name')).toHaveTextContent('Secondary'));

    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() => expect(mocks.updateProviderKey).toHaveBeenCalled());
    const body = mocks.updateProviderKey.mock.calls[0][0];
    expect(body).toMatchObject({
      allow_all_models: true,
      allowed_models: [],
      api_key_name: 'Secondary',
    });
  });

  it('shows error toast when update returns no data', async () => {
    mocks.updateProviderKey.mockResolvedValueOnce({ data: null });
    mocks.params = { tabName: 'api-keys', tabAction: 'edit', tabSubAction: 'Primary' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('cc-name')).toHaveTextContent('Primary'));

    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to create/update API key')
    );
  });

  it('update flow includes api_key when a new secret is supplied', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'edit', tabSubAction: 'Primary' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('cc-name')).toHaveTextContent('Primary'));
    await Promise.resolve();

    fireEvent.click(screen.getByText('cc-set-secret'));
    fireEvent.click(screen.getByText('cc-create'));

    await waitFor(() => expect(mocks.updateProviderKey).toHaveBeenCalled());
    expect(mocks.updateProviderKey.mock.calls[0][0]).toMatchObject({
      api_key: 'sk-new-secret',
    });
  });
});

describe('KeySection - bulk delete', () => {
  it('opens bulk delete dialog when keys selected and deletes them', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    // select keys -> button changes to Delete Selected
    fireEvent.click(screen.getByText('select-all'));
    const deleteBtn = await screen.findByRole('button', { name: /Delete Selected \(2\)/i });
    fireEvent.click(deleteBtn);

    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    mocks.getProviderKeys.mockClear();

    fireEvent.click(screen.getByText('confirm-bulk'));
    await waitFor(() => expect(mocks.deleteProviderKey).toHaveBeenCalledTimes(2));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Selected API keys deleted');
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
  });

  it('shows error when no valid keys to delete', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    fireEvent.click(screen.getByText('select-bad'));
    const deleteBtn = await screen.findByRole('button', { name: /Delete Selected \(1\)/i });
    fireEvent.click(deleteBtn);
    fireEvent.click(screen.getByText('confirm-bulk'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Could not determine which API keys to delete')
    );
    expect(mocks.deleteProviderKey).not.toHaveBeenCalled();
  });

  it('handles bulk delete failure', async () => {
    mocks.deleteProviderKey.mockRejectedValueOnce(new Error('nope'));
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    fireEvent.click(screen.getByText('select-all'));
    const deleteBtn = await screen.findByRole('button', { name: /Delete Selected/i });
    fireEvent.click(deleteBtn);
    fireEvent.click(screen.getByText('confirm-bulk'));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to delete selected API keys')
    );
  });

  it('confirm handler returns early when nothing selected', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));
    // select then deselect to drive selectionChange([]) branch
    fireEvent.click(screen.getByText('select-all'));
    fireEvent.click(screen.getByText('select-none'));
    // No delete button visible now (back to Create)
    expect(screen.getByRole('button', { name: /Create API Key/i })).toBeInTheDocument();
  });

  it('closes bulk dialog via onClose', async () => {
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('rows-count')).toHaveTextContent('2'));

    fireEvent.click(screen.getByText('select-all'));
    const deleteBtn = await screen.findByRole('button', { name: /Delete Selected/i });
    fireEvent.click(deleteBtn);
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByText('close-bulk'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
  });
});

describe('KeySection - route-driven actions', () => {
  it('CREATE route action opens create card', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'create', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    expect(screen.getByTestId('create-card')).toHaveAttribute('data-mode', 'create');
  });

  it('EDIT route action derives form data from apiKeys', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'edit', tabSubAction: 'Primary' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('cc-name')).toHaveTextContent('Primary'));
    expect(screen.getByTestId('cc-provider')).toHaveTextContent('openai');
  });

  it('EDIT route action with unmatched key resets form', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'edit', tabSubAction: 'Unknown' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('create-card')).toBeInTheDocument());
    // form name should remain empty after reset
    await waitFor(() => expect(mocks.getProviderKeys).toHaveBeenCalled());
    expect(screen.getByTestId('cc-name')).toHaveTextContent('');
  });

  it('VIEW route action with subAction selects matching key', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'view', tabSubAction: 'Secondary' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('view-card')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('view-key-name')).toHaveTextContent('Secondary'));
    await waitFor(() => expect(screen.getByTestId('view-has-key')).toHaveTextContent('has-key'));
  });

  it('VIEW route action without subAction renders view with no key', async () => {
    mocks.params = { tabName: 'api-keys', tabAction: 'view', tabSubAction: null };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('view-card')).toBeInTheDocument());
    expect(screen.getByTestId('view-key-name')).toHaveTextContent('none');
    expect(screen.getByTestId('view-has-key')).toHaveTextContent('no-key');
  });

  it('resolves identifier from name fallback when key_name missing', async () => {
    mocks.getProviderKeys.mockResolvedValue({
      data: { data: [{ name: 'NameOnly', provider: 'openai' }] },
    });
    mocks.params = { tabName: 'api-keys', tabAction: 'view', tabSubAction: 'NameOnly' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('view-key-name')).toHaveTextContent('NameOnly'));
    await waitFor(() => expect(screen.getByTestId('view-has-key')).toHaveTextContent('has-key'));
  });

  it('resolves identifier from id fallback when names missing', async () => {
    mocks.getProviderKeys.mockResolvedValue({
      data: { data: [{ id: 42, provider: 'openai' }] },
    });
    mocks.params = { tabName: 'api-keys', tabAction: 'view', tabSubAction: '42' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('view-key-name')).toHaveTextContent('42'));
    await waitFor(() => expect(screen.getByTestId('view-has-key')).toHaveTextContent('has-key'));
  });

  it('returns null identifier for a key with no recognizable fields', async () => {
    // A key with no key_name/name/id forces resolveKeyIdentifier to return null
    // (final branch) while matching another key by id in the same dataset.
    mocks.getProviderKeys.mockResolvedValue({
      data: { data: [{ provider: 'openai' }, { id: 7, provider: 'anthropic' }] },
    });
    mocks.params = { tabName: 'api-keys', tabAction: 'view', tabSubAction: '7' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('view-key-name')).toHaveTextContent('7'));
    await waitFor(() => expect(screen.getByTestId('view-has-key')).toHaveTextContent('has-key'));
  });

  it('VIEW route with encoded subAction decodes it', async () => {
    mocks.getProviderKeys.mockResolvedValue({
      data: { data: [{ id: 9, key_name: 'My Key', name: 'My Key' }] },
    });
    mocks.params = { tabName: 'api-keys', tabAction: 'view', tabSubAction: 'My%20Key' };
    render(<KeySection />);
    await waitFor(() => expect(screen.getByTestId('view-key-name')).toHaveTextContent('My Key'));
    // selectedApiKey is resolved once apiKeys settle and the effect re-runs.
    await waitFor(() => expect(screen.getByTestId('view-has-key')).toHaveTextContent('has-key'));
  });
});
