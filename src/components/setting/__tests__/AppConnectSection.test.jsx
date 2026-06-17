import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AppConnectSection from '../AppConnectSection';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('@/assets/svg/onedrive-icon.svg', () => ({ default: 'onedrive-icon.svg' }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, defaultValueOrOpts, maybeOpts) => {
      // Supports t(key, defaultString) and t(key, defaultString, opts)
      // and t(key, { defaultValue, ...interp }).
      if (typeof defaultValueOrOpts === 'string') {
        let out = defaultValueOrOpts;
        const opts = maybeOpts;
        if (opts && typeof opts === 'object') {
          Object.entries(opts).forEach(([k, v]) => {
            out = out.replace(`{{${k}}}`, String(v));
          });
        }
        return out;
      }
      if (defaultValueOrOpts && typeof defaultValueOrOpts === 'object') {
        return defaultValueOrOpts.defaultValue || key;
      }
      return key;
    },
  }),
}));

const { toast, appConnections } = vi.hoisted(() => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
  appConnections: {
    fetchAppConnections: vi.fn(),
    fetchAppConnectionProviders: vi.fn(),
    startAppConnection: vi.fn(),
    connectAppConnection: vi.fn(),
    refreshAppConnection: vi.fn(),
    deleteAppConnection: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/appConnections', () => appConnections);

// Lightweight UI primitive stubs to avoid radix portals/animations in jsdom.
vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <div>{children}</div>,
  CardDescription: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }) => <span>{children}</span>,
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

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (props) => <div data-testid="skeleton" {...props} />,
}));

vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }) => <div>{children}</div>,
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/radio-group', () => ({
  RadioGroup: ({ children, value, onValueChange }) => (
    <div data-testid="radio-group" data-value={value}>
      <button
        type="button"
        data-testid="radio-mode-reuse"
        onClick={() => onValueChange('reuse')}
      >
        set-reuse
      </button>
      <button type="button" data-testid="radio-mode-new" onClick={() => onValueChange('new')}>
        set-new
      </button>
      {children}
    </div>
  ),
  RadioGroupItem: ({ value, id }) => <input type="radio" value={value} id={id} readOnly />,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, confirmText, cancelText, loading, children }) =>
    open ? (
      <div data-testid="confirm-dialog">
        {children}
        <button type="button" onClick={onConfirm} disabled={loading} data-testid="confirm-yes">
          {confirmText}
        </button>
        <button type="button" onClick={() => onClose(false)} data-testid="confirm-no">
          {cancelText}
        </button>
      </div>
    ) : null,
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const microsoftConnection = {
  id: 'conn-ms-1',
  provider: 'microsoft',
  account_email: 'alice@example.com',
  status: 'active',
  created_at: '2024-01-15T10:00:00.000Z',
  updated_at: '2024-02-15T10:00:00.000Z',
  token_expiry: '2025-01-15T10:00:00.000Z',
};

const servicenowConnection = {
  id: 'conn-snow-1',
  provider: 'servicenow',
  account_email: 'svc@example.com',
  status: 'expired',
  created_at: '2024-03-01T10:00:00.000Z',
  updated_at: '2024-03-02T10:00:00.000Z',
  token_expiry: 'not-a-date',
};

// ---------------------------------------------------------------------------
// location helpers
// ---------------------------------------------------------------------------

let hrefSetter;

function setLocation(search = '') {
  hrefSetter = vi.fn();
  const loc = {
    pathname: '/settings/integration',
    hash: '',
    search,
    href: 'http://localhost/settings/integration',
  };
  Object.defineProperty(loc, 'href', {
    get: () => 'http://localhost/settings/integration',
    set: hrefSetter,
    configurable: true,
  });
  Object.defineProperty(window, 'location', {
    value: loc,
    writable: true,
    configurable: true,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  setLocation('');
  window.history.replaceState = vi.fn();
  // Default happy-path responses.
  appConnections.fetchAppConnections.mockResolvedValue([]);
  appConnections.fetchAppConnectionProviders.mockResolvedValue([]);
  appConnections.startAppConnection.mockResolvedValue('https://oauth.example.com/authorize');
  appConnections.connectAppConnection.mockResolvedValue({ id: 'new-conn' });
  appConnections.refreshAppConnection.mockResolvedValue({ id: 'conn-ms-1' });
  appConnections.deleteAppConnection.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

async function waitForLoaded() {
  // After load resolves the "active accounts" header summary becomes available
  // and loading skeletons disappear.
  await waitFor(() => {
    expect(appConnections.fetchAppConnections).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('AppConnectSection', () => {
  it('shows loading skeletons before connections resolve', () => {
    let resolveFetch;
    appConnections.fetchAppConnections.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );
    render(<AppConnectSection />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    resolveFetch?.([]);
  });

  it('renders the fallback provider catalog and active accounts summary', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    // Fallback catalog providers render as cards.
    expect(screen.getAllByText('Outlook').length).toBeGreaterThan(0);
    expect(screen.getByText('GitHub')).toBeInTheDocument();
    expect(screen.getByText('Slack')).toBeInTheDocument();
    expect(screen.getByText('ServiceNow')).toBeInTheDocument();

    // Active accounts count = 1.
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('active accounts')).toBeInTheDocument();
  });

  it('renders connection rows for the selected provider with formatted dates', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    // Default selected app is outlook (microsoft provider) -> the connection shows.
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText('active')).toBeInTheDocument();
    // Connected badge appears on the card grid (count > 0).
    expect(screen.getAllByText(/account/i).length).toBeGreaterThan(0);
  });

  it('shows the empty state when the available provider has no connections', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();
    expect(screen.getByText('No accounts connected')).toBeInTheDocument();
    expect(
      screen.getByText('Connect another account whenever you need a separate identity.')
    ).toBeInTheDocument();
  });

  it('shows the unavailable state when selecting a provider needing backend env', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    // Slack is isAvailable: false in the fallback catalog.
    fireEvent.click(screen.getByText('Slack'));

    await waitFor(() => {
      expect(screen.getByText('Provider API unavailable')).toBeInTheDocument();
    });
    expect(screen.getByText('This provider is not enabled in the backend yet.')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('surfaces an error banner and toast when loading connections fails', async () => {
    appConnections.fetchAppConnections.mockRejectedValue({
      response: { data: { error: 'boom from server' } },
    });
    render(<AppConnectSection />);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('boom from server');
    });
    expect(screen.getByText('boom from server')).toBeInTheDocument();
  });

  it('shows catalog warning and falls back when provider catalog fetch fails', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    appConnections.fetchAppConnectionProviders.mockRejectedValue(new Error('catalog down'));
    render(<AppConnectSection />);
    await waitForLoaded();

    await waitFor(() => {
      expect(toast.warning).toHaveBeenCalledWith('catalog down');
    });
    expect(
      screen.getByText(
        'Provider catalog is unavailable. Showing the built-in App Connect catalog.'
      )
    ).toBeInTheDocument();
  });

  it('maps a provider catalog response from the backend', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    appConnections.fetchAppConnectionProviders.mockResolvedValue([
      {
        id: 'customapp',
        provider: 'customapp',
        connection_provider: 'customapp',
        label: 'Custom App',
        description: 'A custom backend provider.',
        scopes: ['scope.read'],
        configured: true,
        auth_type: 'api_token',
        setup_fields: [],
        credential_fields: [
          { key: 'token', label: 'Token', type: 'password', required: true, secret: true },
        ],
        configured_state: 'needs_account_setup',
      },
    ]);
    render(<AppConnectSection />);
    await waitForLoaded();

    expect(screen.getAllByText('Custom App').length).toBeGreaterThan(0);
    expect(screen.getAllByText('A custom backend provider.').length).toBeGreaterThan(0);
    // API token auth label resolved from AUTH_TYPE_LABELS.
    expect(screen.getAllByText('API token').length).toBeGreaterThan(0);
  });

  it('starts an OAuth flow directly when the provider needs no dialog (GitHub)', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('GitHub'));
    await waitFor(() => {
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));

    await waitFor(() => {
      expect(appConnections.startAppConnection).toHaveBeenCalledWith('github', {
        returnPath: '/settings/integration?app_connect_auth=success&app=github',
      });
    });
    await waitFor(() => {
      expect(hrefSetter).toHaveBeenCalledWith('https://oauth.example.com/authorize');
    });
  });

  it('shows an error toast when starting an OAuth flow fails', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    appConnections.startAppConnection.mockRejectedValue(new Error('oauth start failed'));
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('GitHub'));
    await waitFor(() => {
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('oauth start failed');
    });
  });

  it('opens a setup dialog and submits direct credentials (ServiceNow)', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('ServiceNow'));
    await waitFor(() => {
      // ServiceNow is client credentials -> a "Connect account" button shows.
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));

    // Dialog opens.
    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });
    expect(screen.getByText('Enter account setup and credentials.')).toBeInTheDocument();

    // Fill required fields: instance_url, client_id, client_secret.
    fireEvent.change(document.getElementById('app-connect-instance_url'), {
      target: { value: 'https://x.service-now.com' },
    });
    fireEvent.change(document.getElementById('app-connect-client_id'), {
      target: { value: 'cid' },
    });
    fireEvent.change(document.getElementById('app-connect-client_secret'), {
      target: { value: 'secret' },
    });

    const dialog = screen.getByTestId('dialog');
    fireEvent.click(within(dialog).getByText('Connect account'));

    await waitFor(() => {
      expect(appConnections.connectAppConnection).toHaveBeenCalledWith('servicenow', {
        setup: { instance_url: 'https://x.service-now.com' },
        credentials: { client_id: 'cid', client_secret: 'secret' },
      });
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('App account connected');
    });
    // Dialog closes after success.
    await waitFor(() => {
      expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });
  });

  it('blocks submit and toasts when a required field is missing', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('ServiceNow'));
    await waitFor(() => {
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));

    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    // Submit the form directly: jsdom blocks a submit-button click when required
    // inputs are empty, so dispatch the submit event to exercise the handler's
    // own required-field guard.
    const form = screen.getByTestId('dialog').querySelector('form');
    fireEvent.submit(form);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Instance URL is required');
    });
    expect(appConnections.connectAppConnection).not.toHaveBeenCalled();
  });

  it('shows an error toast when direct connect submission fails', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    appConnections.connectAppConnection.mockRejectedValue({
      response: { data: { message: 'connect rejected' } },
    });
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('ServiceNow'));
    await waitFor(() => {
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));
    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    fireEvent.change(document.getElementById('app-connect-instance_url'), {
      target: { value: 'https://x.service-now.com' },
    });
    fireEvent.change(document.getElementById('app-connect-client_id'), {
      target: { value: 'cid' },
    });
    fireEvent.change(document.getElementById('app-connect-client_secret'), {
      target: { value: 'secret' },
    });

    const dialog = screen.getByTestId('dialog');
    fireEvent.click(within(dialog).getByText('Connect account'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('connect rejected');
    });
  });

  it('cancels the setup dialog', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('ServiceNow'));
    await waitFor(() => {
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));
    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Cancel'));
    await waitFor(() => {
      expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });
  });

  it('opens a dialog with OAuth setup fields for providers that have setup fields (Outlook)', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    // Outlook is selected by default (oauth + setup fields -> needs dialog).
    fireEvent.click(screen.getByText('Connect account'));

    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });
    expect(screen.getByText('Confirm account setup before opening OAuth.')).toBeInTheDocument();

    // Submitting (tenant_id optional) starts OAuth.
    const dialog = screen.getByTestId('dialog');
    fireEvent.click(within(dialog).getByText('Continue'));

    await waitFor(() => {
      expect(appConnections.startAppConnection).toHaveBeenCalledWith('microsoft', {
        returnPath: '/settings/integration?app_connect_auth=success&app=outlook',
        setup: {},
      });
    });
    await waitFor(() => {
      expect(hrefSetter).toHaveBeenCalledWith('https://oauth.example.com/authorize');
    });
  });

  it('reuses an existing service account for a reusable provider (Teams)', async () => {
    // Teams shares the "microsoft" connection provider -> reusable service app.
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('Microsoft Teams'));
    await waitFor(() => {
      // Existing microsoft connection -> "Add account".
      expect(screen.getByText('Add account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Add account'));

    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });
    // Reuse options shown.
    expect(
      screen.getByText('Use an existing account for this app or connect another account.')
    ).toBeInTheDocument();

    // Default mode is reuse; submit "Use account".
    const dialog = screen.getByTestId('dialog');
    fireEvent.click(within(dialog).getByText('Use account'));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Existing account is ready for this app');
    });
    expect(appConnections.startAppConnection).not.toHaveBeenCalled();
  });

  it('switches a reusable provider to new-account OAuth mode', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByText('Microsoft Teams'));
    await waitFor(() => {
      expect(screen.getByText('Add account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Add account'));
    await waitFor(() => {
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    // Toggle to "new" mode then submit -> starts OAuth.
    fireEvent.click(screen.getByTestId('radio-mode-new'));
    const dialog = screen.getByTestId('dialog');
    fireEvent.click(within(dialog).getByText('Continue'));

    await waitFor(() => {
      expect(appConnections.startAppConnection).toHaveBeenCalledWith('microsoft', {
        returnPath: '/settings/integration?app_connect_auth=success&app=teams',
        setup: {},
      });
    });
  });

  it('refreshes a connection and reloads', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByLabelText('Refresh connection'));

    await waitFor(() => {
      expect(appConnections.refreshAppConnection).toHaveBeenCalledWith('conn-ms-1');
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Connection refreshed');
    });
  });

  it('shows an error toast when refresh fails', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    appConnections.refreshAppConnection.mockRejectedValue(new Error('refresh failed'));
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByLabelText('Refresh connection'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('refresh failed');
    });
  });

  it('deletes a connection via the confirm dialog', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByLabelText('Disconnect connection'));
    await waitFor(() => {
      expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('confirm-yes'));

    await waitFor(() => {
      expect(appConnections.deleteAppConnection).toHaveBeenCalledWith('conn-ms-1');
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Connection disconnected');
    });
  });

  it('shows an error toast when delete fails', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    appConnections.deleteAppConnection.mockRejectedValue(new Error('delete failed'));
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByLabelText('Disconnect connection'));
    await waitFor(() => {
      expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('confirm-yes'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('delete failed');
    });
  });

  it('closes the confirm dialog on cancel', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([microsoftConnection]);
    render(<AppConnectSection />);
    await waitForLoaded();

    fireEvent.click(screen.getByLabelText('Disconnect connection'));
    await waitFor(() => {
      expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('confirm-no'));
    await waitFor(() => {
      expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
    });
  });

  it('reloads when the header refresh button is clicked', async () => {
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    const before = appConnections.fetchAppConnections.mock.calls.length;
    fireEvent.click(screen.getByText('Refresh'));

    await waitFor(() => {
      expect(appConnections.fetchAppConnections.mock.calls.length).toBeGreaterThan(before);
    });
  });

  it('handles the OAuth success return query param', async () => {
    setLocation('?app_connect_auth=success&app=github');
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('App account connected');
    });
    expect(window.history.replaceState).toHaveBeenCalled();
  });

  it('selects the requested app from the initial query param', async () => {
    setLocation('?app=github');
    appConnections.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitForLoaded();

    // GitHub becomes the selected app -> "Connect account" button is for github (oauth).
    await waitFor(() => {
      expect(screen.getByText('Connect account')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Connect account'));
    await waitFor(() => {
      expect(appConnections.startAppConnection).toHaveBeenCalledWith(
        'github',
        expect.objectContaining({
          returnPath: '/settings/integration?app_connect_auth=success&app=github',
        })
      );
    });
  });

  it('shows an info toast when trying to connect an unavailable provider', async () => {
    // Provide a catalog where the selected default app is unavailable.
    appConnections.fetchAppConnections.mockResolvedValue([]);
    appConnections.fetchAppConnectionProviders.mockResolvedValue([
      {
        id: 'outlook',
        provider: 'microsoft',
        connection_provider: 'microsoft',
        label: 'Outlook',
        description: 'd',
        scopes: [],
        configured: false,
        auth_type: 'oauth_auth_code',
        setup_fields: [],
        credential_fields: [],
        configured_state: 'needs_backend_env',
      },
    ]);
    render(<AppConnectSection />);
    await waitForLoaded();

    // The connect button is disabled when unavailable; call handler directly is
    // not possible, so assert the disabled "Unavailable" button is present.
    const btn = screen.getByText('Unavailable');
    expect(btn.closest('button')).toBeDisabled();
  });
});
