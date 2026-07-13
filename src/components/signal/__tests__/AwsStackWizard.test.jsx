import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateIntegration: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: { updateIntegration: (...a) => mocks.updateIntegration(...a) },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

import AwsStackWizard from '../AwsStackWizard';

const AWS_STACK = {
  token_set: true,
  stack: {
    ingest_template: 'AWSTemplateFormatVersion: "2010-09-09"\nResources: {}',
    deploy_cli:
      'aws cloudformation deploy --template-file signal-ingest.yaml --stack-name signal-ingest',
    evidence_template: 'AWSTemplateFormatVersion: "2010-09-09"\nResources: { Role: {} }',
    use_cases: [
      {
        name: 'RDS failover',
        signal: 'RDS EventBridge event',
        rule: 'rds-failover-rule',
        endpoint: 'https://api.example.com/signal/ingest/eventbridge',
        chain: 'db-failover-chain',
        demo: 'simulate-rds-failover',
      },
    ],
    checklist: [
      { step: 1, title: 'Save the token', detail: 'shared secret for the 3 sources' },
      { step: 2, title: 'Deploy the stack', detail: 'wires alarms + change calls + RDS/Health' },
    ],
    notes: ['DLQ retries 3x before dropping', 'ExternalId prevents confused-deputy'],
  },
  sources: [
    { key: 'cloudwatch', enabled: true, has_token: true, has_hmac: false },
    { key: 'cloudtrail', enabled: false, has_token: false, has_hmac: true },
    { key: 'eventbridge', enabled: true, has_token: false, has_hmac: false },
  ],
};

const SOURCE_STATS = {
  cloudwatch: { count: 128, last_seen: new Date(Date.now() - 125_000).toISOString() },
};

function openWizard(props) {
  render(<AwsStackWizard {...props} />);
  fireEvent.click(screen.getByRole('button', { name: /open onboarding/i }));
}

describe('AwsStackWizard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders collapsed with a "token not set" status when there is no data', () => {
    render(<AwsStackWizard />);
    expect(screen.getByText(/token not set/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open onboarding/i })).toBeInTheDocument();
    expect(screen.queryByText(/Shared token/)).not.toBeInTheDocument();
  });

  it('expands to show the onboarding body and collapses again', () => {
    render(<AwsStackWizard awsStack={AWS_STACK} />);
    fireEvent.click(screen.getByRole('button', { name: /open onboarding/i }));
    expect(screen.getByText(/Shared token/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hide onboarding/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /hide onboarding/i }));
    expect(screen.queryByText(/Shared token/)).not.toBeInTheDocument();
  });

  it('shows "token configured" when the stack reports a saved token', () => {
    render(<AwsStackWizard awsStack={AWS_STACK} />);
    expect(screen.getByText(/token configured/)).toBeInTheDocument();
  });

  it('renders no optional sections and no deploy_cli block when the stack has no extra data', () => {
    openWizard({ awsStack: { token_set: false, stack: {}, sources: [] } });
    expect(screen.queryByText(/What this wiring catches/)).not.toBeInTheDocument();
    expect(screen.queryByText('Checklist')).not.toBeInTheDocument();
    expect(screen.queryByText(/DLQ retries/)).not.toBeInTheDocument();
    expect(document.querySelector('pre')).not.toBeInTheDocument();
  });

  it('blocks saving an empty token without calling signalApi', () => {
    openWizard({ awsStack: AWS_STACK });
    fireEvent.click(screen.getByRole('button', { name: /save to the 3 sources/i }));
    expect(screen.getByText('enter or generate a token first')).toBeInTheDocument();
    expect(mocks.updateIntegration).not.toHaveBeenCalled();
  });

  it('generates a random token and reveals it as plain text', () => {
    openWizard({ awsStack: AWS_STACK });
    const input = screen.getByLabelText(/X-Signal-Token/);
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /generate/i }));
    expect(input).toHaveAttribute('type', 'text');
    expect(input.value).toMatch(/^sigtok_[0-9a-f]{48}$/);
  });

  it('saves a typed token to all three EventBridge-fed sources', async () => {
    mocks.updateIntegration.mockResolvedValue({});
    const onChanged = vi.fn();
    openWizard({ awsStack: AWS_STACK, onChanged });
    fireEvent.change(screen.getByLabelText(/X-Signal-Token/), {
      target: { value: 'sigtok_manual123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save to the 3 sources/i }));

    await screen.findByText(/✓ saved/);
    expect(mocks.updateIntegration).toHaveBeenCalledWith('cloudwatch', {
      token: 'sigtok_manual123',
    });
    expect(mocks.updateIntegration).toHaveBeenCalledWith('cloudtrail', {
      token: 'sigtok_manual123',
    });
    expect(mocks.updateIntegration).toHaveBeenCalledWith('eventbridge', {
      token: 'sigtok_manual123',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Token saved to cloudwatch · cloudtrail · eventbridge'
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('toasts the error message when saving the token fails', async () => {
    mocks.updateIntegration.mockRejectedValue(new Error('token rejected'));
    openWizard({ awsStack: AWS_STACK });
    fireEvent.change(screen.getByLabelText(/X-Signal-Token/), { target: { value: 'sigtok_x' } });
    fireEvent.click(screen.getByRole('button', { name: /save to the 3 sources/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('token rejected'));
  });

  it('falls back to a generic error message when the rejection has none', async () => {
    mocks.updateIntegration.mockRejectedValue({});
    openWizard({ awsStack: AWS_STACK });
    fireEvent.change(screen.getByLabelText(/X-Signal-Token/), { target: { value: 'sigtok_x' } });
    fireEvent.click(screen.getByRole('button', { name: /save to the 3 sources/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to save token'));
  });

  it('copies the ingest template, deploy CLI, and evidence template to the clipboard', () => {
    const writeText = vi.fn();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    openWizard({ awsStack: AWS_STACK });

    const copyTemplateButtons = screen.getAllByRole('button', { name: /copy template/i });
    expect(copyTemplateButtons).toHaveLength(2);

    fireEvent.click(copyTemplateButtons[0]);
    expect(writeText).toHaveBeenCalledWith(AWS_STACK.stack.ingest_template);

    fireEvent.click(screen.getByRole('button', { name: /copy deploy cli/i }));
    expect(writeText).toHaveBeenCalledWith(AWS_STACK.stack.deploy_cli);
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Deploy CLI copied');

    fireEvent.click(copyTemplateButtons[1]);
    expect(writeText).toHaveBeenCalledWith(AWS_STACK.stack.evidence_template);
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Template copied');
  });

  it('triggers a browser download for the ingest and evidence templates', () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    openWizard({ awsStack: AWS_STACK });
    fireEvent.click(screen.getByRole('button', { name: /signal-ingest\.yaml/i }));
    fireEvent.click(screen.getByRole('button', { name: /signal-evidence-role\.yaml/i }));
    expect(clickSpy).toHaveBeenCalledTimes(2);
    clickSpy.mockRestore();
  });

  it('renders the deploy CLI block only when the stack provides one', () => {
    openWizard({ awsStack: AWS_STACK });
    expect(screen.getByText(AWS_STACK.stack.deploy_cli)).toBeInTheDocument();
  });

  it('shows live source verification state for each source', () => {
    openWizard({ awsStack: AWS_STACK, sourceStats: SOURCE_STATS });

    const cloudwatchRow = screen.getByText('CloudWatch').closest('li');
    expect(cloudwatchRow).toHaveTextContent('enabled');
    expect(cloudwatchRow).toHaveTextContent('token ✓');
    expect(cloudwatchRow).toHaveTextContent('128 events');
    expect(cloudwatchRow).toHaveTextContent('receiving');

    const cloudtrailRow = screen.getByText('CloudTrail').closest('li');
    expect(cloudtrailRow).toHaveTextContent('disabled');
    expect(cloudtrailRow).toHaveTextContent('HMAC ✓');
    expect(cloudtrailRow).toHaveTextContent('waiting for first event');
    expect(cloudtrailRow).toHaveTextContent('not receiving');

    const eventbridgeRow = screen.getByText('EventBridge').closest('li');
    expect(eventbridgeRow).toHaveTextContent('no credential');
    expect(eventbridgeRow).toHaveTextContent('not receiving');
  });

  it('renders the use-case table with a stripped-origin endpoint', () => {
    openWizard({ awsStack: AWS_STACK });
    expect(screen.getByText('RDS failover')).toBeInTheDocument();
    expect(screen.getByText('/signal/ingest/eventbridge')).toBeInTheDocument();
  });

  it('renders the checklist and notes', () => {
    openWizard({ awsStack: AWS_STACK });
    expect(screen.getByText('Save the token')).toBeInTheDocument();
    expect(screen.getByText(/shared secret for the 3 sources/)).toBeInTheDocument();
    expect(screen.getByText(/DLQ retries 3x before dropping/)).toBeInTheDocument();
  });
});
