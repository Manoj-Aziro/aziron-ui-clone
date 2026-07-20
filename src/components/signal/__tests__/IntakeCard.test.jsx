import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateIntegration: vi.fn(),
  integrationSetup: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    updateIntegration: (...a) => mocks.updateIntegration(...a),
    integrationSetup: (...a) => mocks.integrationSetup(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

import IntakeCard from '../IntakeCard';

describe('IntakeCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // SourceSetup (a real child rendered when "Setup & connect" is toggled) calls
    // this on mount — keep a safe resolved default so tests that never touch that
    // toggle aren't affected, and tests that do can override it.
    mocks.integrationSetup.mockResolvedValue({});
  });

  it('renders a disabled source with no stats', () => {
    render(
      <IntakeCard
        source={{ key: 'slack', name: 'Slack', enabled: false, description: 'Declares via Slack.' }}
      />
    );
    expect(screen.getByText('Slack')).toBeInTheDocument();
    expect(screen.getByText('S')).toBeInTheDocument();
    expect(screen.getByText('Declares via Slack.')).toBeInTheDocument();
    expect(screen.getByText(/disabled/)).toBeInTheDocument();
    expect(screen.getByText(/INTAKE/)).toBeInTheDocument();
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(screen.getByRole('button', { name: /setup & connect/i })).toBeInTheDocument();
    expect(screen.queryByText('Webhook URL')).not.toBeInTheDocument();
  });

  it('shows receiving with a declared count when enabled and recently active', () => {
    render(
      <IntakeCard
        source={{
          key: 'jira',
          name: 'Jira Cloud',
          enabled: true,
          description: 'Declares via Jira.',
          health: {
            key: 'jira',
            state: 'receiving',
            last_accepted: new Date(Date.now() - 125_000).toISOString(),
          },
        }}
        stats={{ count: 12, last_seen: new Date(Date.now() - 125_000).toISOString() }}
      />
    );
    const status = screen.getByText(/receiving/);
    expect(status.textContent).toContain('12 declared');
    expect(screen.getByRole('switch')).toBeChecked();
  });

  it('shows rejecting when the last error is newer than the last received event', () => {
    render(
      <IntakeCard
        source={{
          key: 'teams',
          name: 'Teams',
          enabled: true,
          description: 'Declares via Teams.',
          health: {
            key: 'teams',
            state: 'rejecting',
            last_error: 'signature mismatch',
            last_rejected: new Date(Date.now() - 1_000).toISOString(),
          },
        }}
        stats={{ count: 3, last_seen: new Date(Date.now() - 3_600_000).toISOString() }}
      />
    );
    expect(screen.getByText(/rejecting/)).toBeInTheDocument();
  });

  it('shows "never seen" when the backend has not accepted an event', () => {
    render(
      <IntakeCard
        source={{
          key: 'jira',
          name: 'Jira Cloud',
          enabled: true,
          description: 'Declares via Jira.',
          health: { key: 'jira', state: 'never_seen' },
        }}
      />
    );
    expect(screen.getByText(/never seen/)).toBeInTheDocument();
  });

  it('toggles the source on and calls onChanged on success', async () => {
    mocks.updateIntegration.mockResolvedValue({});
    const onChanged = vi.fn();
    render(
      <IntakeCard
        source={{ key: 'slack', name: 'Slack', enabled: false, description: 'x' }}
        onChanged={onChanged}
      />
    );
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() =>
      expect(mocks.updateIntegration).toHaveBeenCalledWith('slack', { enabled: true })
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('toasts the error message when the toggle fails', async () => {
    mocks.updateIntegration.mockRejectedValue(new Error('server unavailable'));
    render(
      <IntakeCard source={{ key: 'slack', name: 'Slack', enabled: false, description: 'x' }} />
    );
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('server unavailable'));
  });

  it('falls back to a generic error message when the rejection has none', async () => {
    mocks.updateIntegration.mockRejectedValue({});
    render(
      <IntakeCard source={{ key: 'slack', name: 'Slack', enabled: false, description: 'x' }} />
    );
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to update source'));
  });

  it('shows and hides the setup panel', async () => {
    mocks.integrationSetup.mockResolvedValue({
      webhook_url: 'https://api.example.com/signal/ingest/slack',
      title: 'Slack setup',
      snippet: 'curl -s -X POST https://api.example.com/signal/ingest/slack',
    });
    render(
      <IntakeCard source={{ key: 'slack', name: 'Slack', enabled: false, description: 'x' }} />
    );

    fireEvent.click(screen.getByRole('button', { name: /setup & connect/i }));
    expect(screen.getByRole('button', { name: /hide setup/i })).toBeInTheDocument();

    await screen.findByText('Webhook URL');
    expect(screen.getByText('https://api.example.com/signal/ingest/slack')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /hide setup/i }));
    expect(screen.queryByText('Webhook URL')).not.toBeInTheDocument();
  });

  it('disables mutations and setup for a read-only viewer', () => {
    render(
      <IntakeCard
        source={{ key: 'slack', name: 'Slack', enabled: true, description: 'x' }}
        readOnly
      />
    );
    expect(screen.getByRole('switch')).toBeDisabled();
    expect(screen.getByText('read only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /setup & connect/i })).not.toBeInTheDocument();
  });
});
