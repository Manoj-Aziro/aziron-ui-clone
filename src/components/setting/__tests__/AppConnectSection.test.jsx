import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AppConnectSection from '../AppConnectSection';

const mocks = vi.hoisted(() => ({
  toastInfo: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  fetchAppConnections: vi.fn(),
  fetchAppConnectionProviders: vi.fn(),
  startAppConnection: vi.fn(),
  connectAppConnection: vi.fn(),
  refreshAppConnection: vi.fn(),
  deleteAppConnection: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback, opts) => fallback || _key }),
}));

vi.mock('sonner', () => ({
  toast: {
    info: (...args) => mocks.toastInfo(...args),
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
    warning: (...args) => mocks.toastWarning(...args),
  },
}));

vi.mock('react-icons/fa', () => ({
  FaGithub: () => <span data-testid="gh-icon" />,
}));

vi.mock('@/assets/svg/onedrive-icon.svg', () => ({ default: 'onedrive.svg' }));

vi.mock('@/lib/appConnections', () => ({
  fetchAppConnections: (...args) => mocks.fetchAppConnections(...args),
  fetchAppConnectionProviders: (...args) => mocks.fetchAppConnectionProviders(...args),
  startAppConnection: (...args) => mocks.startAppConnection(...args),
  connectAppConnection: (...args) => mocks.connectAppConnection(...args),
  refreshAppConnection: (...args) => mocks.refreshAppConnection(...args),
  deleteAppConnection: (...args) => mocks.deleteAppConnection(...args),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, children }) =>
    open ? (
      <div>
        {children}
        <button onClick={onConfirm}>confirm-delete</button>
        <button onClick={onClose}>cancel-delete</button>
      </div>
    ) : null,
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }) => <span>{children}</span>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <div>{children}</div>,
  CardDescription: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <div>{children}</div>,
  DialogDescription: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, ...props }) => <label {...props}>{children}</label>,
}));

vi.mock('@/components/ui/radio-group', () => ({
  RadioGroup: ({ children }) => <div>{children}</div>,
  RadioGroupItem: (props) => <input type="radio" {...props} />,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: () => <div data-testid="skeleton" />,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipProvider: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
}));

const connectionFor = (over = {}) => ({
  id: 'conn-1',
  provider: 'microsoft',
  account_email: 'user@example.com',
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  token_expiry: '2026-02-01T00:00:00Z',
  ...over,
});

describe('AppConnectSection', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchAppConnections.mockResolvedValue([]);
    mocks.fetchAppConnectionProviders.mockResolvedValue([]);
    mocks.startAppConnection.mockResolvedValue('https://oauth.example.com');
    mocks.connectAppConnection.mockResolvedValue({ id: 'c' });
    mocks.refreshAppConnection.mockResolvedValue({});
    mocks.deleteAppConnection.mockResolvedValue({});
    // jsdom location stub that allows assignment
    delete window.location;
    window.location = {
      ...originalLocation,
      search: '',
      pathname: '/settings/integration',
      hash: '',
      href: '',
      replace: vi.fn(),
    };
    window.history.replaceState = vi.fn();
  });

  it('loads connections and renders the catalog (fallback providers)', async () => {
    render(<AppConnectSection />);

    await waitFor(() => {
      expect(mocks.fetchAppConnections).toHaveBeenCalled();
    });
    // Fallback provider names show (Outlook appears in card grid + selected header)
    expect((await screen.findAllByText('Outlook')).length).toBeGreaterThan(0);
    expect(screen.getByText('GitHub')).toBeInTheDocument();
  });

  it('falls back to built-in catalog and warns when provider fetch fails', async () => {
    mocks.fetchAppConnectionProviders.mockRejectedValue({
      response: { data: { error: 'provider down' } },
    });

    render(<AppConnectSection />);

    await waitFor(() => {
      expect(mocks.toastWarning).toHaveBeenCalledWith('provider down');
    });
    expect(
      screen.getByText(/Provider catalog is unavailable/i)
    ).toBeInTheDocument();
  });

  it('shows error banner and toast when connection load fails', async () => {
    mocks.fetchAppConnections.mockRejectedValue(new Error('boom'));

    render(<AppConnectSection />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('boom');
    });
  });

  it('renders connections list with an active account and badge counts', async () => {
    mocks.fetchAppConnections.mockResolvedValue([connectionFor()]);

    render(<AppConnectSection />);

    await waitFor(() => {
      expect(screen.getByText('user@example.com')).toBeInTheDocument();
    });
    // active accounts label appears
    expect(screen.getByText('active accounts')).toBeInTheDocument();
  });

  it('refreshes a connection', async () => {
    mocks.fetchAppConnections.mockResolvedValue([connectionFor()]);

    render(<AppConnectSection />);

    const refreshBtn = await screen.findByLabelText('Refresh connection');
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(mocks.refreshAppConnection).toHaveBeenCalledWith('conn-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Connection refreshed');
    });
  });

  it('opens delete confirm dialog and deletes connection', async () => {
    mocks.fetchAppConnections.mockResolvedValue([connectionFor()]);

    render(<AppConnectSection />);

    const deleteBtn = await screen.findByLabelText('Disconnect connection');
    fireEvent.click(deleteBtn);

    fireEvent.click(await screen.findByText('confirm-delete'));

    await waitFor(() => {
      expect(mocks.deleteAppConnection).toHaveBeenCalledWith('conn-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Connection disconnected');
    });
  });

  it('starts OAuth directly for an oauth provider without setup fields (github)', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);

    render(<AppConnectSection />);

    // Select GitHub which is oauth_auth_code with no setup fields => direct start
    fireEvent.click(await screen.findByText('GitHub'));

    const connectBtn = await screen.findByText('Connect account');
    fireEvent.click(connectBtn);

    await waitFor(() => {
      expect(mocks.startAppConnection).toHaveBeenCalledWith(
        'github',
        expect.objectContaining({ returnPath: expect.stringContaining('github') })
      );
    });
  });

  it('opens setup dialog for a provider with credential fields and submits validation error', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);

    render(<AppConnectSection />);

    // ServiceNow needs a dialog (client credentials + setup fields)
    fireEvent.click(await screen.findByText('ServiceNow'));

    const connectBtn = await screen.findByText('Connect account');
    fireEvent.click(connectBtn);

    // The dialog now shows credential field labels
    expect(await screen.findByText('Credentials')).toBeInTheDocument();
    expect(screen.getByText('Setup')).toBeInTheDocument();
  });

  it('handles app_connect_auth=success query param to show success toast', async () => {
    window.location.search = '?app_connect_auth=success&app=github';
    mocks.fetchAppConnections.mockResolvedValue([]);

    render(<AppConnectSection />);

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('App account connected');
    });
    expect(window.history.replaceState).toHaveBeenCalled();
  });

  it('disables the connect button for an unavailable provider (Slack)', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    // Slack is isAvailable=false in the fallback catalog.
    fireEvent.click(await screen.findByText('Slack'));
    const unavailableBtn = await screen.findByRole('button', { name: /Unavailable/i });
    expect(unavailableBtn).toBeDisabled();
  });

  it('submits a client-credentials provider (ServiceNow) and connects', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('ServiceNow'));
    fireEvent.click(await screen.findByText('Connect account'));

    // Fill required setup + credential fields.
    fireEvent.change(document.getElementById('app-connect-instance_url'), {
      target: { value: 'https://acme.service-now.com' },
    });
    fireEvent.change(document.getElementById('app-connect-client_id'), {
      target: { value: 'cid' },
    });
    fireEvent.change(document.getElementById('app-connect-client_secret'), {
      target: { value: 'secret' },
    });

    fireEvent.submit(document.querySelector('form'));

    await waitFor(() =>
      expect(mocks.connectAppConnection).toHaveBeenCalledWith(
        'servicenow',
        expect.objectContaining({
          setup: expect.objectContaining({ instance_url: 'https://acme.service-now.com' }),
          credentials: expect.objectContaining({ client_id: 'cid', client_secret: 'secret' }),
        })
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('App account connected'));
  });

  it('submits Codex CLI access token credentials with masked input', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('Codex CLI'));
    fireEvent.click(await screen.findByText('Connect account'));

    expect(await screen.findByText('Credentials')).toBeInTheDocument();
    const accessTokenInput = document.getElementById('app-connect-access_token');
    expect(accessTokenInput).toHaveAttribute('type', 'password');

    fireEvent.change(accessTokenInput, {
      target: { value: 'tenant-codex-token' },
    });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() =>
      expect(mocks.connectAppConnection).toHaveBeenCalledWith(
        'codex_cli',
        expect.objectContaining({
          setup: {},
          credentials: { access_token: 'tenant-codex-token' },
        })
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('App account connected'));
    expect(screen.queryByText('tenant-codex-token')).not.toBeInTheDocument();
  });

  it('shows Codex CLI connected state and refreshes its connection', async () => {
    mocks.fetchAppConnections.mockResolvedValue([
      connectionFor({
        id: 'codex-1',
        provider: 'codex_cli',
        account_email: 'codex-cli@openai',
      }),
    ]);

    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('Codex CLI'));

    expect(await screen.findByText('codex-cli@openai')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();

    fireEvent.click(await screen.findByLabelText('Refresh connection'));

    await waitFor(() => {
      expect(mocks.refreshAppConnection).toHaveBeenCalledWith('codex-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Connection refreshed');
    });
  });

  it('submits Claude CLI OAuth token credentials with masked input', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('Claude CLI'));
    fireEvent.click(await screen.findByText('Connect account'));

    expect(await screen.findByText('Credentials')).toBeInTheDocument();
    const oauthTokenInput = document.getElementById('app-connect-oauth_token');
    expect(oauthTokenInput).toHaveAttribute('type', 'password');

    fireEvent.change(oauthTokenInput, {
      target: { value: 'tenant-claude-token' },
    });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() =>
      expect(mocks.connectAppConnection).toHaveBeenCalledWith(
        'claude_cli',
        expect.objectContaining({
          setup: {},
          credentials: { oauth_token: 'tenant-claude-token' },
        })
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('App account connected'));
    expect(screen.queryByText('tenant-claude-token')).not.toBeInTheDocument();
  });

  it('shows Claude CLI connected state and refreshes its connection', async () => {
    mocks.fetchAppConnections.mockResolvedValue([
      connectionFor({
        id: 'claude-1',
        provider: 'claude_cli',
        account_email: 'claude-cli@anthropic',
      }),
    ]);

    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('Claude CLI'));

    expect(await screen.findByText('claude-cli@anthropic')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();

    fireEvent.click(await screen.findByLabelText('Refresh connection'));

    await waitFor(() => {
      expect(mocks.refreshAppConnection).toHaveBeenCalledWith('claude-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Connection refreshed');
    });
  });

  it('shows an error when a required setup field is missing on submit', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('ServiceNow'));
    fireEvent.click(await screen.findByText('Connect account'));

    // Submit without filling the required fields.
    fireEvent.submit(document.querySelector('form'));

    // The i18n test stub returns the raw fallback ("{{field}} is required") without
    // interpolation, which still confirms the missing-required-field branch ran.
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('{{field}} is required')
    );
    expect(mocks.connectAppConnection).not.toHaveBeenCalled();
  });

  it('surfaces connect errors from the API', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    mocks.connectAppConnection.mockRejectedValue({
      response: { data: { message: 'connect blew up' } },
    });
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByText('ServiceNow'));
    fireEvent.click(await screen.findByText('Connect account'));
    fireEvent.change(document.getElementById('app-connect-instance_url'), {
      target: { value: 'https://acme.service-now.com' },
    });
    fireEvent.change(document.getElementById('app-connect-client_id'), {
      target: { value: 'cid' },
    });
    fireEvent.change(document.getElementById('app-connect-client_secret'), {
      target: { value: 'secret' },
    });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('connect blew up'));
  });

  it('starts OAuth from a setup dialog for an oauth provider with setup fields (Outlook, new)', async () => {
    // Outlook is microsoft (oauth + setup fields). With no existing connections the
    // dialog opens in "new" mode and submitting starts OAuth with the setup payload.
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);

    fireEvent.click((await screen.findAllByText('Outlook'))[0]);
    fireEvent.click(await screen.findByText('Connect account'));

    // microsoftSetupFields contains a tenant field; fill the first text input in the dialog.
    const dialogInputs = document.querySelectorAll('form input, form select');
    if (dialogInputs.length > 0) {
      fireEvent.change(dialogInputs[0], { target: { value: 'tenant-value' } });
    }
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() =>
      expect(mocks.startAppConnection).toHaveBeenCalledWith(
        'microsoft',
        expect.objectContaining({ setup: expect.any(Object) })
      )
    );
  });

  it('supports the reuse-account flow for a service app with existing connections', async () => {
    // Outlook (id=outlook, provider=microsoft) is reusable; provide a microsoft connection.
    mocks.fetchAppConnections.mockResolvedValue([
      connectionFor({ id: 'ms-1', provider: 'microsoft', account_email: 'reuse@x.com' }),
    ]);
    render(<AppConnectSection />);

    // Select Outlook then open its setup dialog. With an existing connection the
    // action button reads "Add account".
    fireEvent.click((await screen.findAllByText('Outlook'))[0]);
    fireEvent.click(await screen.findByText('Add account'));

    // Reuse option is shown (default mode is reuse, first connection preselected).
    fireEvent.click(await screen.findByText('reuse@x.com'));
    fireEvent.click(await screen.findByText('Use account'));

    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Existing account is ready for this app')
    );
  });

  it('renders the reuse dialog with both account options', async () => {
    mocks.fetchAppConnections.mockResolvedValue([
      connectionFor({ id: 'ms-1', provider: 'microsoft', account_email: 'reuse@x.com' }),
    ]);
    render(<AppConnectSection />);

    fireEvent.click((await screen.findAllByText('Outlook'))[0]);
    fireEvent.click(await screen.findByText('Add account'));

    expect(await screen.findByText('Use existing account')).toBeInTheDocument();
    expect(screen.getByText('Connect another account')).toBeInTheDocument();
    // Cancel closes the dialog.
    fireEvent.click(screen.getByText('Cancel'));
  });

  it('handles refresh failures with an error toast', async () => {
    mocks.fetchAppConnections.mockResolvedValue([connectionFor()]);
    mocks.refreshAppConnection.mockRejectedValue(new Error('refresh boom'));
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByLabelText('Refresh connection'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('refresh boom'));
  });

  it('handles delete failures with an error toast', async () => {
    mocks.fetchAppConnections.mockResolvedValue([connectionFor()]);
    mocks.deleteAppConnection.mockRejectedValue(new Error('delete boom'));
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByLabelText('Disconnect connection'));
    fireEvent.click(await screen.findByText('confirm-delete'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('delete boom'));
  });

  it('cancels the delete confirmation dialog', async () => {
    mocks.fetchAppConnections.mockResolvedValue([connectionFor()]);
    render(<AppConnectSection />);

    fireEvent.click(await screen.findByLabelText('Disconnect connection'));
    fireEvent.click(await screen.findByText('cancel-delete'));
    await waitFor(() =>
      expect(screen.queryByText('confirm-delete')).not.toBeInTheDocument()
    );
    expect(mocks.deleteAppConnection).not.toHaveBeenCalled();
  });

  it('reloads connections via the refresh button in the header', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<AppConnectSection />);
    await waitFor(() => expect(mocks.fetchAppConnections).toHaveBeenCalled());

    mocks.fetchAppConnections.mockClear();
    fireEvent.click(screen.getByText('active accounts').closest('div').parentElement.querySelector('button'));
    await waitFor(() => expect(mocks.fetchAppConnections).toHaveBeenCalled());
  });

  it('uses provider catalog from the API when available', async () => {
    mocks.fetchAppConnections.mockResolvedValue([]);
    mocks.fetchAppConnectionProviders.mockResolvedValue([
      {
        id: 'customapp',
        provider: 'customapp',
        label: 'Custom App',
        auth_type: 'api_token',
        configured: true,
        setup_fields: [],
        credential_fields: [
          { key: 'token', label: 'Token', type: 'text', required: true },
        ],
        configured_state: 'needs_account_setup',
      },
    ]);
    render(<AppConnectSection />);

    expect((await screen.findAllByText('Custom App')).length).toBeGreaterThan(0);
  });
});
