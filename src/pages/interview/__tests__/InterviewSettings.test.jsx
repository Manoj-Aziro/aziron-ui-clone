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
});
