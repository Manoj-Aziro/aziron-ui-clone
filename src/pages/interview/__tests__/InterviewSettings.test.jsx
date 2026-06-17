import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import InterviewSettings from '../InterviewSettings';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
    put: (...args) => mocks.put(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const settingsPayload = {
  teams: {
    transcript_mode: 'manual_upload',
    graph_configured: false,
    organizer_configured: false,
    graph_base_url: 'https://graph.microsoft.com',
    recordings_stored: false,
  },
  model: {
    provider: 'openai',
    model: 'gpt-4.1',
    endpoint_configured: true,
    mandatory: true,
    timeout_seconds: 30,
  },
  documents: {
    max_upload_mb: 25,
    docling_configured: true,
    malware_scan_configured: true,
    malware_scan_required: true,
  },
  retention: {
    cv: 365,
    jd: 365,
    transcript: 180,
    scorecard: 365,
  },
  score_rubric: {},
};

const mynexthireConnector = {
  provider: 'mynexthire',
  name: 'MyNextHire',
  status: 'active',
  base_url: '',
  base_url_configured: false,
  auth_type: 'client_headers',
  auth_token_configured: false,
  auth_token_env: '',
  oauth_client_configured: false,
  client_header_configured: false,
  client_id_env: 'TA_MYNEXTHIRE_CLIENT_ID',
  client_secret_env: 'TA_MYNEXTHIRE_CLIENT_SECRET',
  token_url_configured: false,
  token_url_env: '',
  webhook_secret_configured: false,
  webhook_secret_env: '',
  ready_for_sync: false,
  stores_raw_secrets_in_db: false,
  settings: {
    auth_type: 'client_headers',
    client_id_env: 'TA_MYNEXTHIRE_CLIENT_ID',
    client_secret_env: 'TA_MYNEXTHIRE_CLIENT_SECRET',
    requisitions_path: '',
    candidates_path: '',
    applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
    application_detail_path: '/core-apis/v1/supply/application/object',
    requisition_detail_path: '/core-apis/v1/demand/requisition/object',
    scorecard_push_path: '',
    stage_update_path: '',
  },
};

function mockInitialLoad(connector = mynexthireConnector) {
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/settings') {
      return Promise.resolve({ data: settingsPayload });
    }
    if (url === '/api/v1/ta/ats/connectors') {
      return Promise.resolve({ data: { data: [connector] } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

describe('InterviewSettings', () => {
  beforeEach(() => {
    mockInitialLoad();
    mocks.put.mockResolvedValue({
      data: {
        ...mynexthireConnector,
        base_url: 'https://api.mynexthire.com',
        base_url_configured: true,
      },
    });
  });

  it('saves MyNextHire Core API connector settings with env references only', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );

    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    await user.clear(screen.getByLabelText('Base URL'));
    await user.type(screen.getByLabelText('Base URL'), 'https://api.mynexthire.com');
    await user.type(
      screen.getByLabelText('Webhook Secret Env Var'),
      'TA_MYNEXTHIRE_WEBHOOK_SECRET'
    );
    await user.type(screen.getByLabelText('Application ID Keys'), 'mnhApplicationRef');
    await user.click(within(panel).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/ats/connectors/mynexthire',
        expect.objectContaining({
          status: 'active',
          base_url: 'https://api.mynexthire.com',
          auth_token_env: '',
          webhook_secret_env: 'TA_MYNEXTHIRE_WEBHOOK_SECRET',
          settings: expect.objectContaining({
            auth_type: 'client_headers',
            client_id_env: 'TA_MYNEXTHIRE_CLIENT_ID',
            client_secret_env: 'TA_MYNEXTHIRE_CLIENT_SECRET',
            applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
            application_detail_path: '/core-apis/v1/supply/application/object',
            requisition_detail_path: '/core-apis/v1/demand/requisition/object',
            application_id_keys: 'mnhApplicationRef',
          }),
        })
      );
    });

    const [, payload] = mocks.put.mock.calls[0];

    expect(payload).not.toHaveProperty('client_secret');
    expect(payload.settings).not.toHaveProperty('client_secret');
    expect(payload.settings).not.toHaveProperty('token_url_env');
    expect(payload.settings.client_secret_env).toBe('TA_MYNEXTHIRE_CLIENT_SECRET');
  });

  it('runs ATS sync preview as a dry run before mutating sync', async () => {
    const user = userEvent.setup();
    const readyConnector = {
      ...mynexthireConnector,
      base_url: 'https://api.mynexthire.com',
      base_url_configured: true,
      client_header_configured: true,
      ready_for_sync: true,
    };
    mockInitialLoad(readyConnector);
    mocks.post.mockResolvedValue({
      data: {
        provider: 'mynexthire',
        status: 'preview',
        dry_run: true,
        records_read: 1,
        requisitions_imported: 1,
        candidates_imported: 1,
        applications_imported: 1,
        skipped: 0,
      },
    });

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );

    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /preview sync/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/mynexthire/sync', {
        dry_run: true,
      });
    });
    expect(await screen.findByText('Records Read')).toBeInTheDocument();
  });

  it('renders settings cards and runs retention dry-run and purge', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { status: 'ok', deleted: 3 } });

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );

    await screen.findByText('Microsoft Teams');
    expect(screen.getByText('Model Provider')).toBeInTheDocument();
    expect(screen.getByText('Document Ingestion')).toBeInTheDocument();
    expect(screen.getByText('Retention')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /dry run/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/retention/purge', { dry_run: true });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Retention dry-run complete');

    await user.click(screen.getByRole('button', { name: /purge expired/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/retention/purge', { dry_run: false });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Retention purge complete');
  });

  it('shows error toast when retention command fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('retention boom'));

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );

    await screen.findByText('Retention');
    await user.click(screen.getByRole('button', { name: /dry run/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('retention boom');
    });
  });

  it('refreshes via the header action', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    mocks.get.mockClear();
    await user.click(screen.getByRole('button', { name: /refresh/i }));
    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/v1/ta/settings');
    });
  });

  it('shows error toasts when settings and connectors both fail to load', async () => {
    mocks.get.mockReset();
    mocks.get.mockImplementation((url) => {
      if (url === '/api/v1/ta/settings') return Promise.reject({});
      return Promise.reject({});
    });
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load Talent Assurance settings');
    });
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load ATS connector status');
  });

  it('validates a ready connector and renders validation checks', async () => {
    const user = userEvent.setup();
    const readyConnector = {
      ...mynexthireConnector,
      base_url_configured: true,
      client_header_configured: true,
      ready_for_sync: true,
      status: 'active',
    };
    mockInitialLoad(readyConnector);
    mocks.post.mockResolvedValue({
      data: {
        status: 'valid',
        validated: '2026-01-01',
        checks: [
          { capability: 'requisitions', status: 'ok', records: 5 },
          { capability: 'candidates', status: 'error', error: 'bad creds' },
        ],
      },
    });

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /validate/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/mynexthire/validate', undefined);
    });
    expect(await screen.findByText('bad creds')).toBeInTheDocument();
    expect(screen.getByText('5 records')).toBeInTheDocument();
  });

  it('runs full sync and renders the imported counts', async () => {
    const user = userEvent.setup();
    const readyConnector = {
      ...mynexthireConnector,
      base_url_configured: true,
      client_header_configured: true,
      ready_for_sync: true,
      status: 'active',
    };
    mockInitialLoad(readyConnector);
    mocks.post.mockResolvedValue({
      data: {
        status: 'synced',
        requisitions_imported: 2,
        candidates_imported: 3,
        applications_imported: 4,
        skipped: 1,
      },
    });

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /sync data/i }));
    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/mynexthire/sync', undefined);
    });
    expect(await screen.findByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('Synced')).toBeInTheDocument();
  });

  it('renders an error result when a connector action fails', async () => {
    const user = userEvent.setup();
    const readyConnector = {
      ...mynexthireConnector,
      base_url_configured: true,
      client_header_configured: true,
      ready_for_sync: true,
      status: 'active',
    };
    mockInitialLoad(readyConnector);
    mocks.post.mockRejectedValue({ response: { data: { error: 'sync rejected' } } });

    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /sync data/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sync rejected');
    });
    expect(await screen.findByText('sync rejected')).toBeInTheDocument();
  });

  it('cancels the connector edit form', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    expect(screen.getByLabelText('Base URL')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByLabelText('Base URL')).not.toBeInTheDocument();
    });
  });

  it('switches auth type to bearer token and oauth in the edit form', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    // change status select to exercise ConnectorSelectField onChange
    await user.click(screen.getByText('MyNextHire Gateway Headers'));
    const options = await screen.findAllByText('Bearer Token');
    await user.click(options[options.length - 1]);
    expect(await screen.findByLabelText('Bearer Token Env Var')).toBeInTheDocument();
  });

  it('handles a save failure in the connector form', async () => {
    const user = userEvent.setup();
    mocks.put.mockReset();
    mocks.put.mockRejectedValue(new Error('save boom'));
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');
    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    await user.click(within(panel).getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save boom');
    });
  });

  it('renders the app_connect config source variant with disabled readiness', async () => {
    const appConnectConnector = {
      ...mynexthireConnector,
      status: 'disabled',
      ready_for_sync: false,
      client_id_env: '',
      client_secret_env: '',
      auth_token_env: '',
      settings: {
        ...mynexthireConnector.settings,
        config_source: 'app_connect',
        app_connect_account: 'acme@corp',
      },
    };
    mockInitialLoad(appConnectConnector);
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    expect(screen.getByText('App Connect')).toBeInTheDocument();
    expect(screen.getByText('Open App Connect')).toBeInTheDocument();
    expect(screen.getByText('acme@corp')).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
  });

  it('renders the oauth connector variant with token URL configured', async () => {
    const oauthConnector = {
      ...mynexthireConnector,
      auth_type: 'oauth_client_credentials',
      oauth_client_configured: true,
      token_url_configured: true,
      base_url_configured: true,
      status: 'active',
      ready_for_sync: false,
    };
    mockInitialLoad(oauthConnector);
    render(
      <MemoryRouter>
        <InterviewSettings />
      </MemoryRouter>
    );
    await screen.findByText('ATS Connectors');
    expect(screen.getByText('Needs config')).toBeInTheDocument();
  });
});
