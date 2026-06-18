import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

const SETTINGS_URL = '/api/v1/ta/settings';
const CONNECTORS_URL = '/api/v1/ta/ats/connectors';
const RETENTION_PURGE_URL = '/api/v1/ta/retention/purge';

const settingsPayload = {
  teams: {
    transcript_mode: 'manual_upload',
    graph_configured: true,
    organizer_configured: true,
    graph_base_url: 'https://graph.microsoft.com',
    recordings_stored: true,
  },
  model: {
    provider: 'openai',
    model: 'gpt-4.1',
    endpoint_configured: true,
    mandatory: false,
    timeout_seconds: 0,
  },
  documents: {
    max_upload_mb: 0,
    docling_configured: true,
    malware_scan_configured: true,
    malware_scan_required: false,
  },
  retention: {
    cv: 365,
    transcript: 180,
  },
  score_rubric: { quality: { weight: 0.5 } },
};

// An OAuth connector that is ready for sync, sourced from app_connect.
const oauthConnector = {
  provider: 'workday',
  name: 'Workday',
  status: 'active',
  base_url: 'https://wd.example.com',
  base_url_configured: true,
  auth_type: 'oauth_client_credentials',
  auth_token_configured: false,
  auth_token_env: '',
  oauth_client_configured: true,
  client_header_configured: false,
  client_id_env: 'TA_WD_CLIENT_ID',
  client_secret_env: 'TA_WD_CLIENT_SECRET',
  token_url_configured: true,
  token_url_env: 'TA_WD_TOKEN_URL',
  webhook_secret_configured: true,
  webhook_secret_env: 'TA_WD_WEBHOOK',
  ready_for_sync: true,
  stores_raw_secrets_in_db: false,
  settings: {
    auth_type: 'oauth_client_credentials',
    config_source: 'app_connect',
    app_connect_account: 'wd-account@aziro.com',
    client_id_env: 'TA_WD_CLIENT_ID',
    client_secret_env: 'TA_WD_CLIENT_SECRET',
    token_url_env: 'TA_WD_TOKEN_URL',
    token_auth_method: 'client_secret_post',
    scope: 'recruiting',
    requisitions_path: '/api/v1/requisitions',
    candidates_path: '/api/v1/candidates',
    applications_path: '/api/v1/applications',
    application_detail_path: '',
    requisition_detail_path: '',
    scorecard_push_path: '',
    stage_update_path: '',
  },
};

// A bearer-token connector that is NOT configured (missing base url + token).
const bearerConnector = {
  provider: 'greenhouse',
  name: 'Greenhouse',
  status: 'disabled',
  base_url: '',
  base_url_configured: false,
  auth_type: 'bearer_token',
  auth_token_configured: false,
  auth_token_env: '',
  oauth_client_configured: false,
  client_header_configured: false,
  client_id_env: '',
  client_secret_env: '',
  token_url_configured: false,
  token_url_env: '',
  webhook_secret_configured: false,
  webhook_secret_env: '',
  ready_for_sync: false,
  settings: {
    auth_type: 'bearer_token',
    config_source: 'ta_connector',
  },
};

function mockLoad(connectors) {
  mocks.get.mockImplementation((url) => {
    if (url === SETTINGS_URL) return Promise.resolve({ data: settingsPayload });
    if (url === CONNECTORS_URL) return Promise.resolve({ data: { data: connectors } });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <InterviewSettings />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('InterviewSettings - load and base render', () => {
  it('renders the empty-connectors placeholder when none are returned', async () => {
    mockLoad([]);
    renderPage();

    expect(await screen.findByText('ATS Connectors')).toBeInTheDocument();
    expect(screen.getByText('No ATS connector status is available.')).toBeInTheDocument();
    expect(screen.getByText('Microsoft Teams')).toBeInTheDocument();
    expect(screen.getByText('Model Provider')).toBeInTheDocument();
    expect(screen.getByText('Document Ingestion')).toBeInTheDocument();
    expect(screen.getByText('Retention')).toBeInTheDocument();
    expect(screen.getAllByText(/days/).length).toBeGreaterThan(0);
    expect(screen.getByText('Scorecard Rubric')).toBeInTheDocument();
  });

  it('shows toast errors when both settings and connectors fail to load', async () => {
    mocks.get.mockImplementation((url) => {
      if (url === SETTINGS_URL)
        return Promise.reject({ response: { data: { message: 'settings boom' } } });
      if (url === CONNECTORS_URL)
        return Promise.reject({ response: { data: { error: 'connectors boom' } } });
      return Promise.reject(new Error('unexpected'));
    });

    renderPage();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('settings boom');
    });
    expect(mocks.toastError).toHaveBeenCalledWith('connectors boom');
    expect(await screen.findByText('No ATS connector status is available.')).toBeInTheDocument();
  });
});

describe('InterviewSettings - retention actions', () => {
  it('runs a retention dry-run and renders the last result JSON block', async () => {
    const user = userEvent.setup();
    mockLoad([]);
    mocks.post.mockResolvedValue({ data: { dry_run: true, eligible: 12 } });

    renderPage();
    await screen.findByText('ATS Connectors');

    await user.click(screen.getByRole('button', { name: /dry run/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(RETENTION_PURGE_URL, { dry_run: true });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Retention dry-run complete');
    expect(await screen.findByText(/"eligible": 12/)).toBeInTheDocument();
  });

  it('runs a destructive purge and surfaces a failure toast on error', async () => {
    const user = userEvent.setup();
    mockLoad([]);
    mocks.post.mockRejectedValue({ response: { data: { message: 'purge denied' } } });

    renderPage();
    await screen.findByText('ATS Connectors');

    await user.click(screen.getByRole('button', { name: /purge expired/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(RETENTION_PURGE_URL, { dry_run: false });
    });
    expect(mocks.toastError).toHaveBeenCalledWith('purge denied');
  });
});

describe('InterviewSettings - bearer connector configure form', () => {
  beforeEach(() => {
    mockLoad([bearerConnector]);
  });

  it('shows blocked-by missing items and renders the bearer-token edit form', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Greenhouse').closest('.rounded-lg');

    expect(within(panel).getByText(/Blocked by/)).toHaveTextContent('active status');
    expect(within(panel).getByText(/Blocked by/)).toHaveTextContent('tenant base URL');
    expect(within(panel).getByText(/Blocked by/)).toHaveTextContent('bearer token env value');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));

    expect(screen.getByLabelText('Bearer Token Env Var')).toBeInTheDocument();
    expect(screen.queryByLabelText('Client ID Env Var')).not.toBeInTheDocument();
  });

  it('saves a bearer connector and clears the form, omitting OAuth-only settings', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: { ...bearerConnector, base_url_configured: true } });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Greenhouse').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    await user.type(screen.getByLabelText('Base URL'), 'https://gh.example.com');
    await user.type(screen.getByLabelText('Bearer Token Env Var'), 'TA_GH_TOKEN');
    await user.click(within(panel).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/ats/connectors/greenhouse',
        expect.objectContaining({
          base_url: 'https://gh.example.com',
          auth_token_env: 'TA_GH_TOKEN',
          settings: expect.objectContaining({ auth_type: 'bearer_token' }),
        })
      );
    });
    const [, payload] = mocks.put.mock.calls[0];
    expect(payload.settings).not.toHaveProperty('client_id_env');
    expect(payload.settings).not.toHaveProperty('token_url_env');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('ATS connector saved');
  });

  it('cancels editing without calling the API', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Greenhouse').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    expect(screen.getByLabelText('Bearer Token Env Var')).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.queryByLabelText('Bearer Token Env Var')).not.toBeInTheDocument();
    });
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('surfaces an error toast when saving the connector fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue({ response: { data: { message: 'save failed' } } });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Greenhouse').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));
    await user.type(screen.getByLabelText('Base URL'), 'https://gh.example.com');
    await user.click(within(panel).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save failed');
    });
  });
});

describe('InterviewSettings - OAuth connector form and switching auth types', () => {
  beforeEach(() => {
    mockLoad([oauthConnector]);
  });

  it('renders OAuth-specific config rows and app connect account', async () => {
    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    expect(within(panel).getByText('Token URL')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /open app connect/i })).toBeInTheDocument();
    expect(within(panel).getByText('App Connect Account')).toBeInTheDocument();
    expect(within(panel).getByText('wd-account@aziro.com')).toBeInTheDocument();
  });

  it('shows OAuth env-var fields in edit form and saves OAuth-only settings', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: oauthConnector });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));

    expect(screen.getByLabelText('Client ID Env Var')).toBeInTheDocument();
    expect(screen.getByLabelText('Client Secret Env Var')).toBeInTheDocument();
    expect(screen.getByLabelText('Token URL Env Var')).toBeInTheDocument();
    expect(screen.getByLabelText('Scope')).toBeInTheDocument();

    // Exercise the OAuth field onChange handlers + a path field + webhook env.
    await user.type(screen.getByLabelText('Client ID Env Var'), 'X');
    await user.type(screen.getByLabelText('Client Secret Env Var'), 'Y');
    await user.type(screen.getByLabelText('Token URL Env Var'), 'Z');
    await user.type(screen.getByLabelText('Scope'), 'extra');
    await user.type(screen.getByLabelText('Webhook Secret Env Var'), 'W');
    await user.type(screen.getByLabelText('Requisitions Path'), '/r');

    // Change the Token Auth select (token_auth_method onChange).
    const tokenAuthGroup = within(panel).getByText('Token Auth').parentElement;
    const tokenAuthTrigger = tokenAuthGroup.querySelector('[role="combobox"], button');
    await user.click(tokenAuthTrigger);
    await user.click(await screen.findByText('Client Secret Basic'));

    await user.click(within(panel).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalled();
    });
    const [, payload] = mocks.put.mock.calls[0];
    expect(payload.settings).toMatchObject({
      auth_type: 'oauth_client_credentials',
      client_id_env: expect.stringContaining('TA_WD_CLIENT_ID'),
      client_secret_env: expect.stringContaining('TA_WD_CLIENT_SECRET'),
      token_url_env: expect.stringContaining('TA_WD_TOKEN_URL'),
      scope: expect.stringContaining('recruiting'),
      token_auth_method: 'client_secret_basic',
    });
    // Typed characters were appended to the existing env values.
    expect(payload.settings.client_id_env).toContain('X');
    expect(payload.webhook_secret_env).toContain('W');
    expect(payload.settings.requisitions_path).toContain('/r');
    expect(payload.auth_token_env).toBe('');
  });

  it('switches auth type to bearer token and reveals the bearer field', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));

    const authGroup = within(panel).getByText('Auth Type').parentElement;
    const authTrigger = authGroup.querySelector('[role="combobox"], button');
    await user.click(authTrigger);
    const bearerOption = await screen.findByText('Bearer Token');
    await user.click(bearerOption);

    expect(await screen.findByLabelText('Bearer Token Env Var')).toBeInTheDocument();
    expect(screen.queryByLabelText('Token URL Env Var')).not.toBeInTheDocument();
  });
});

describe('InterviewSettings - connector actions (validate/sync/preview)', () => {
  const readyConnector = {
    ...oauthConnector,
    settings: { ...oauthConnector.settings, config_source: 'ta_connector' },
  };

  beforeEach(() => {
    mockLoad([readyConnector]);
  });

  it('validates a connector and renders the validation checks summary', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({
      data: {
        status: 'passed',
        validated: '2026-06-17T00:00:00Z',
        checks: [
          { capability: 'list_requisitions', status: 'ok', records: 5 },
          { capability: 'push_scorecard', status: 'failed', error: 'no permission' },
        ],
      },
    });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /validate/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/workday/validate', undefined);
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('ATS validation complete');
    expect(await screen.findByText(/Validation/)).toBeInTheDocument();
    expect(screen.getByText('List Requisitions')).toBeInTheDocument();
    expect(screen.getByText('no permission')).toBeInTheDocument();
    expect(screen.getByText('5 records')).toBeInTheDocument();
  });

  it('runs a full sync and renders the sync result summary', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({
      data: {
        status: 'completed',
        requisitions_imported: 3,
        candidates_imported: 4,
        applications_imported: 5,
        skipped: 1,
      },
    });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /sync data/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/workday/sync', undefined);
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('ATS sync complete');
    expect(await screen.findByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('Requisitions')).toBeInTheDocument();
  });

  it('renders an error summary and toast when a connector action fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue({ response: { data: { error: 'validation exploded' } } });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /validate/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('validation exploded');
    });
    expect(await screen.findByText('validation exploded')).toBeInTheDocument();
  });

  it('refreshes data via the header Refresh button', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('ATS Connectors');

    mocks.get.mockClear();
    await user.click(screen.getByRole('button', { name: /refresh/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith(SETTINGS_URL);
    });
    expect(mocks.get).toHaveBeenCalledWith(CONNECTORS_URL);
  });
});

// A client_headers (MyNextHire-style) connector that is not configured, to hit
// the client_headers missing-items branch and the mynexthire field-mapping form.
const mnhConnector = {
  provider: 'mynexthire',
  name: 'MyNextHire',
  status: 'disabled',
  base_url: '',
  base_url_configured: false,
  auth_type: 'client_headers',
  auth_token_configured: false,
  oauth_client_configured: false,
  client_header_configured: false,
  client_id_env: 'TA_MNH_CLIENT_ID',
  client_secret_env: 'TA_MNH_CLIENT_SECRET',
  token_url_configured: false,
  webhook_secret_configured: false,
  ready_for_sync: false,
  settings: {
    auth_type: 'client_headers',
    config_source: 'ta_connector',
    client_id_env: 'TA_MNH_CLIENT_ID',
    client_secret_env: 'TA_MNH_CLIENT_SECRET',
    applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
  },
};

describe('InterviewSettings - additional branches', () => {
  it('lists client-header missing items and edits name/status + mapping fields', async () => {
    const user = userEvent.setup();
    mockLoad([mnhConnector]);
    mocks.put.mockResolvedValue({ data: mnhConnector });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('MyNextHire').closest('.rounded-lg');

    // client_headers branch of connectorMissingItems.
    expect(within(panel).getByText(/Blocked by/)).toHaveTextContent('client header env values');

    await user.click(within(panel).getByRole('button', { name: /configure/i }));

    // Edit the Name field (onChange name) and a webhook env (onChange webhook_secret_env).
    const nameInput = screen.getByLabelText('Name');
    await user.type(nameInput, 'X');
    await user.type(screen.getByLabelText('Webhook Secret Env Var'), 'TA_MNH_WEBHOOK');

    // Field-mapping section appears only for mynexthire; edit a mapping field.
    expect(screen.getByText('Field Mapping')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Candidate ID Keys'), 'candId');

    // Change Status select to Active (onChange status).
    const statusGroup = within(panel).getByText('Status').parentElement;
    const statusTrigger = statusGroup.querySelector('[role="combobox"], button');
    await user.click(statusTrigger);
    await user.click(await screen.findByText('Active'));

    await user.click(within(panel).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalled();
    });
    const [, payload] = mocks.put.mock.calls[0];
    expect(payload.name).toContain('X');
    expect(payload.status).toBe('active');
    expect(payload.webhook_secret_env).toBe('TA_MNH_WEBHOOK');
    expect(payload.settings.candidate_id_keys).toBe('candId');
    // client_headers includes client envs but not token_url/scope.
    expect(payload.settings.client_id_env).toBe('TA_MNH_CLIENT_ID');
    expect(payload.settings).not.toHaveProperty('token_url_env');
  });

  it('shows OAuth missing items when oauth client + token url are not configured', async () => {
    const incompleteOauth = {
      ...oauthConnector,
      oauth_client_configured: false,
      token_url_configured: false,
      ready_for_sync: false,
      settings: { ...oauthConnector.settings, config_source: 'ta_connector' },
    };
    mockLoad([incompleteOauth]);

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    const blocked = within(panel).getByText(/Blocked by/);
    expect(blocked).toHaveTextContent('OAuth client env values');
    expect(blocked).toHaveTextContent('token URL');
  });

  it('runs a sync preview (dry run) and renders preview-labeled summary', async () => {
    const user = userEvent.setup();
    const ready = {
      ...oauthConnector,
      settings: { ...oauthConnector.settings, config_source: 'ta_connector' },
    };
    mockLoad([ready]);
    mocks.post.mockResolvedValue({
      data: {
        status: 'preview',
        dry_run: true,
        records_read: 9,
        requisitions_imported: 1,
        candidates_imported: 2,
        applications_imported: 3,
      },
    });

    renderPage();
    await screen.findByText('ATS Connectors');
    const panel = screen.getByText('Workday').closest('.rounded-lg');

    await user.click(within(panel).getByRole('button', { name: /preview sync/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/workday/sync', { dry_run: true });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('ATS sync preview complete');
    // Preview-specific labels.
    expect(await screen.findByText('Records Read')).toBeInTheDocument();
    expect(screen.getByText('Requisitions Ready')).toBeInTheDocument();
  });

  it('handles a thrown (non-settled) error inside load via the outer catch', async () => {
    // Make Promise.allSettled reject by throwing synchronously from get on the
    // first call so the try/catch outer branch runs.
    let calls = 0;
    mocks.get.mockImplementation((url) => {
      calls += 1;
      if (calls === 1) throw new Error('sync explode');
      if (url === SETTINGS_URL) return Promise.resolve({ data: settingsPayload });
      if (url === CONNECTORS_URL) return Promise.resolve({ data: { data: [] } });
      return Promise.reject(new Error('unexpected'));
    });

    renderPage();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sync explode');
    });
  });
});
