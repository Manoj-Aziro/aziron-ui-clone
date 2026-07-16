import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalIntegrations: vi.fn(),
  putDelivery: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  awsStackWizardProps: null,
  integrationCardCalls: [],
  intakeCardCalls: [],
  signalRole: 'admin',
}));

vi.mock('@/pages/Signal/hooks/useSignalIntegrations', () => ({
  useSignalIntegrations: (...args) => mocks.useSignalIntegrations(...args),
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => ({ role: mocks.signalRole }),
}));

// DeliveryCard is already covered by its own stable test suite
// (DeliveryCard.test.jsx) and is simple to wire, so it is rendered for real
// here to also exercise the page's onSaved=reload plumbing. That means its
// own dependencies need mocking so the real signalApiService/apiClient chain
// never loads.
vi.mock('@/services/signalApiService', () => ({
  signalApi: { putDelivery: (...a) => mocks.putDelivery(...a) },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

// AwsStackWizard / IntegrationCard / IntakeCard are owned by other agents'
// batches of component tests — stub them and capture the props the page
// passes down.
vi.mock('@/components/signal/AwsStackWizard', () => ({
  default: (props) => {
    mocks.awsStackWizardProps = props;
    return <div data-testid="aws-stack-wizard">aws-stack-wizard-stub</div>;
  },
}));

vi.mock('@/components/signal/IntegrationCard', () => ({
  default: (props) => {
    mocks.integrationCardCalls.push(props);
    return <div data-testid={`integration-card-${props.source.key}`}>integration-card-stub</div>;
  },
}));

vi.mock('@/components/signal/IntakeCard', () => ({
  default: (props) => {
    mocks.intakeCardCalls.push(props);
    return <div data-testid={`intake-card-${props.source.key}`}>intake-card-stub</div>;
  },
}));

import SignalIntegrations from '../SignalIntegrations';

function setHook(overrides = {}) {
  mocks.useSignalIntegrations.mockReturnValue({
    sources: [],
    delivery: null,
    awsStack: null,
    overview: null,
    sourceHealth: [],
    sourceStats: {},
    loading: false,
    error: null,
    optionalErrors: [],
    lastUpdated: null,
    reload: vi.fn(),
    ...overrides,
  });
}

describe('SignalIntegrations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.awsStackWizardProps = null;
    mocks.integrationCardCalls = [];
    mocks.intakeCardCalls = [];
    mocks.signalRole = 'admin';
  });

  it('shows the skeleton while loading with no sources or delivery yet', () => {
    setHook({ loading: true, sources: [], delivery: null });
    render(<SignalIntegrations />);
    expect(screen.getByLabelText('Loading integrations')).toBeInTheDocument();
  });

  it('keeps showing data during a quiet background poll instead of the skeleton', () => {
    setHook({
      loading: true,
      sources: [{ key: 'cloudwatch', kind: 'alerts' }],
      delivery: { jira_project: 'SIG' },
    });
    render(<SignalIntegrations />);
    expect(screen.queryByLabelText('Loading integrations')).not.toBeInTheDocument();
    expect(screen.getByTestId('aws-stack-wizard')).toBeInTheDocument();
  });

  it('shows an error panel with a retry action when loading failed with no sources yet', () => {
    const reload = vi.fn();
    setHook({ error: new Error('integrations service unreachable'), sources: [], reload });
    render(<SignalIntegrations />);
    expect(screen.getByText('integrations service unreachable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, sources: [] });
    render(<SignalIntegrations />);
    expect(screen.getByText('Failed to load integrations')).toBeInTheDocument();
  });

  it('ignores a stale error and keeps rendering once sources have already loaded', () => {
    setHook({
      error: new Error('poll hiccup'),
      sources: [{ key: 'cloudwatch', kind: 'alerts' }],
    });
    render(<SignalIntegrations />);
    expect(screen.queryByText('poll hiccup')).not.toBeInTheDocument();
    expect(screen.getByTestId('aws-stack-wizard')).toBeInTheDocument();
  });

  it('splits sources into alert and intake cards and forwards per-source stats', () => {
    setHook({
      sources: [
        {
          key: 'cloudwatch',
          kind: 'alerts',
          name: 'CloudWatch',
          health: { key: 'cloudwatch', state: 'stale' },
        },
        { key: 'datadog', name: 'Datadog' },
        { key: 'slack', name: 'Slack' },
        { key: 'custom-hook', kind: 'intake', name: 'Custom hook' },
      ],
      sourceStats: { cloudwatch: { count: 12 }, slack: { count: 3 } },
      delivery: {},
      awsStack: { status: 'ready' },
    });
    render(<SignalIntegrations />);

    expect(screen.getByTestId('integration-card-cloudwatch')).toBeInTheDocument();
    expect(screen.getByTestId('integration-card-datadog')).toBeInTheDocument();
    expect(screen.getByTestId('intake-card-slack')).toBeInTheDocument();
    expect(screen.getByTestId('intake-card-custom-hook')).toBeInTheDocument();

    expect(mocks.integrationCardCalls).toHaveLength(2);
    expect(mocks.intakeCardCalls).toHaveLength(2);

    const cloudwatchCall = mocks.integrationCardCalls.find((p) => p.source.key === 'cloudwatch');
    expect(cloudwatchCall.stats).toEqual({ count: 12 });
    expect(cloudwatchCall.source.health).toEqual({ key: 'cloudwatch', state: 'stale' });
    const datadogCall = mocks.integrationCardCalls.find((p) => p.source.key === 'datadog');
    expect(datadogCall.stats).toBeUndefined();
    const slackCall = mocks.intakeCardCalls.find((p) => p.source.key === 'slack');
    expect(slackCall.stats).toEqual({ count: 3 });

    expect(mocks.awsStackWizardProps.awsStack).toEqual({ status: 'ready' });
    expect(mocks.awsStackWizardProps.sourceStats).toEqual({
      cloudwatch: { count: 12 },
      slack: { count: 3 },
    });
  });

  it('renders no intake grid when every source is an alert source', () => {
    setHook({
      sources: [{ key: 'cloudwatch', kind: 'alerts' }],
      delivery: {},
    });
    render(<SignalIntegrations />);
    expect(screen.getByTestId('integration-card-cloudwatch')).toBeInTheDocument();
    expect(mocks.intakeCardCalls).toHaveLength(0);
  });

  it('wires the shared reload callback into every child component', () => {
    const reload = vi.fn();
    setHook({
      sources: [{ key: 'cloudwatch', kind: 'alerts' }, { key: 'slack' }],
      delivery: {},
      awsStack: {},
      reload,
    });
    render(<SignalIntegrations />);
    expect(mocks.awsStackWizardProps.onChanged).toBe(reload);
    expect(mocks.integrationCardCalls[0].onChanged).toBe(reload);
    expect(mocks.intakeCardCalls[0].onChanged).toBe(reload);
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ sources: [{ key: 'cloudwatch' }], delivery: {}, reload });
    render(<SignalIntegrations />);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('reports source-health partial failure while preserving integration rows and counts', () => {
    setHook({
      sources: [
        {
          key: 'cloudwatch',
          name: 'CloudWatch',
          health: { key: 'cloudwatch', state: 'idle' },
        },
      ],
      sourceStats: { cloudwatch: { count: 120 } },
      delivery: {},
      optionalErrors: ['source health'],
    });

    render(<SignalIntegrations />);

    expect(screen.getByText(/Integration data is unavailable: source health/)).toBeInTheDocument();
    expect(mocks.integrationCardCalls[0].source.health.state).toBe('idle');
    expect(mocks.integrationCardCalls[0].stats).toEqual({ count: 120 });
  });

  it('renders a read-only viewer surface without admin onboarding or mutation controls', () => {
    mocks.signalRole = 'viewer';
    setHook({
      sources: [{ key: 'cloudwatch', kind: 'alerts', name: 'CloudWatch' }],
      delivery: { jira_project: 'SIG', mode: 'shadow' },
    });
    render(<SignalIntegrations />);

    expect(mocks.useSignalIntegrations).toHaveBeenCalledWith({ admin: false });
    expect(screen.getByText(/Read-only integration view/)).toBeInTheDocument();
    expect(screen.queryByTestId('aws-stack-wizard')).not.toBeInTheDocument();
    expect(mocks.integrationCardCalls[0].readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: /apply/i })).not.toBeInTheDocument();
  });

  it('renders the real delivery card seeded from the hook and saves through it back to reload', async () => {
    mocks.putDelivery.mockResolvedValue({});
    const reload = vi.fn();
    setHook({
      sources: [],
      delivery: { jira_project: 'OPS', slack_channel: '#ops-alerts' },
      reload,
    });
    render(<SignalIntegrations />);

    expect(screen.getByPlaceholderText('SIG')).toHaveValue('OPS');
    expect(screen.getByPlaceholderText('#incidents')).toHaveValue('#ops-alerts');

    fireEvent.click(screen.getByRole('button', { name: /apply/i }));
    await waitFor(() =>
      expect(mocks.putDelivery).toHaveBeenCalledWith({
        jira_project: 'OPS',
        slack_channel: '#ops-alerts',
      })
    );
    expect(reload).toHaveBeenCalled();
  });
});
