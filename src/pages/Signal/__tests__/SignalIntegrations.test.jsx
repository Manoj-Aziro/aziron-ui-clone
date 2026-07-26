import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalIntegrations: vi.fn(),
  putDelivery: vi.fn(),
  signalConfig: vi.fn(),
  signalMeta: vi.fn(),
  signalEvents: vi.fn(),
  signalProposals: vi.fn(),
  signalTopology: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  awsStackWizardProps: null,
  integrationCardCalls: [],
  intakeCardCalls: [],
  signalRole: 'admin',
}));

vi.mock('@/pages/Signal/hooks/useSignalIntegrations', () => ({
  useSignalIntegrations: (...args) => mocks.useSignalIntegrations(...args),
}));

// The workstation shim polls incidents + probes an API; stub the hook to a stable
// default workstation so the board renders deterministically, while keeping the
// pure view-helper exports (workstationSummary/workstationLabels) that WorkstationBar
// and ManageWorkstations import from the same module.
vi.mock('@/pages/Signal/hooks/useSignalWorkstations', async (importOriginal) => ({
  ...(await importOriginal()),
  useSignalWorkstations: () => ({
    workstations: [{ id: 'default', name: 'stg01 · aziron-mesh', labels: {}, stats: {} }],
    active: 'default',
    activeWs: { id: 'default', name: 'stg01 · aziron-mesh', labels: {}, stats: {} },
    recent: ['default'],
    incidents: [],
    apiAvailable: false,
    mode: 'board',
    setMode: vi.fn(),
    setActive: vi.fn(),
    createWorkstation: vi.fn(),
    renameWorkstation: vi.fn(),
    archiveWorkstation: vi.fn(),
  }),
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => ({ role: mocks.signalRole }),
}));

// Stage 3 engine snapshot (config / events sample / pending proposals) — the
// page tolerates each part being absent, but the mocks mirror the real engine
// response shapes; per-test fixtures configure the flagged-capability states.
vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    putDelivery: (...a) => mocks.putDelivery(...a),
    config: (...a) => mocks.signalConfig(...a),
    meta: (...a) => mocks.signalMeta(...a),
    events: (...a) => mocks.signalEvents(...a),
    proposals: (...a) => mocks.signalProposals(...a),
    topology: (...a) => mocks.signalTopology(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
    info: (...a) => mocks.toastInfo(...a),
  },
}));

// AwsStackWizard / IntegrationCard / IntakeCard live inside the inspector Sheet;
// stub them and capture the props the page passes down when a node is opened.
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

function renderPage() {
  return render(
    <MemoryRouter>
      <SignalIntegrations />
    </MemoryRouter>
  );
}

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
    // Default engine snapshot: live config, no flagged fields anywhere, an
    // older engine without the /meta capabilities surface (presence-detection
    // fallback), and a build without the discovery layer (proposals endpoint
    // unavailable).
    mocks.signalConfig.mockResolvedValue({
      weights: { signature: 0.4, topology: 0.25, causal: 0.2, change: 0.1, temporal: 0.05 },
      attach_threshold: 0.6,
    });
    mocks.signalMeta.mockRejectedValue(new Error('meta unavailable'));
    mocks.signalEvents.mockResolvedValue({ events: [] });
    mocks.signalProposals.mockRejectedValue(new Error('proposals unavailable'));
    mocks.signalTopology.mockRejectedValue(new Error('topology unavailable'));
  });

  it('shows the skeleton while loading with no sources or delivery yet', () => {
    setHook({ loading: true, sources: [], delivery: null });
    renderPage();
    expect(screen.getByLabelText('Loading integrations')).toBeInTheDocument();
  });

  it('keeps showing the board during a quiet background poll instead of the skeleton', () => {
    setHook({
      loading: true,
      sources: [{ key: 'cloudwatch', kind: 'alerts', enabled: true }],
      delivery: { jira_project: 'SIG' },
    });
    renderPage();
    expect(screen.queryByLabelText('Loading integrations')).not.toBeInTheDocument();
    expect(screen.getByText('Senders')).toBeInTheDocument();
    expect(screen.getByText('Outcomes')).toBeInTheDocument();
  });

  it('shows an error panel with a retry action when loading failed with no sources yet', () => {
    const reload = vi.fn();
    setHook({ error: new Error('integrations service unreachable'), sources: [], reload });
    renderPage();
    expect(screen.getByText('integrations service unreachable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, sources: [] });
    renderPage();
    expect(screen.getByText('Failed to load integrations')).toBeInTheDocument();
  });

  it('renders sources as board nodes and opens the source inspector on click', () => {
    setHook({
      sources: [
        {
          key: 'cloudwatch',
          kind: 'alerts',
          name: 'CloudWatch',
          enabled: true,
          health: { key: 'cloudwatch', state: 'stale' },
        },
        { key: 'slack', name: 'Slack', enabled: true },
      ],
      sourceStats: { cloudwatch: { count: 12 } },
      delivery: {},
    });
    renderPage();

    // sources appear as nodes, not inline cards
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
    expect(screen.getByText('Slack')).toBeInTheDocument();
    expect(mocks.integrationCardCalls).toHaveLength(0);

    // clicking a telemetry node opens its IntegrationCard inspector with live stats
    fireEvent.click(screen.getByRole('button', { name: /CloudWatch/ }));
    expect(screen.getByTestId('integration-card-cloudwatch')).toBeInTheDocument();
    const call = mocks.integrationCardCalls.at(-1);
    expect(call.stats).toEqual({ count: 12 });
    expect(call.source.health).toEqual({ key: 'cloudwatch', state: 'stale' });
  });

  it('opens an intake source in the IntakeCard inspector', () => {
    setHook({
      sources: [{ key: 'custom-hook', kind: 'intake', name: 'Custom hook', enabled: true }],
      sourceStats: { 'custom-hook': { count: 3 } },
      delivery: {},
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Custom hook/ }));
    expect(screen.getByTestId('intake-card-custom-hook')).toBeInTheDocument();
    expect(mocks.intakeCardCalls.at(-1).stats).toEqual({ count: 3 });
  });

  it('opens AWS onboarding (AwsStackWizard) from the AWS sender group', () => {
    setHook({
      sources: [{ key: 'cloudwatch', kind: 'alerts', name: 'CloudWatch', enabled: true }],
      sourceStats: { cloudwatch: { count: 12 } },
      awsStack: { status: 'ready' },
      delivery: {},
    });
    renderPage();
    expect(screen.queryByTestId('aws-stack-wizard')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /AWS onboarding/i }));
    expect(screen.getByTestId('aws-stack-wizard')).toBeInTheDocument();
    expect(mocks.awsStackWizardProps.awsStack).toEqual({ status: 'ready' });
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {}, reload });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('surfaces an optional-data partial failure banner', () => {
    setHook({
      sources: [{ key: 'cloudwatch', name: 'CloudWatch', enabled: true }],
      sourceStats: { cloudwatch: { count: 120 } },
      delivery: {},
      optionalErrors: ['source health'],
    });
    renderPage();
    expect(screen.getByText(/Integration data is unavailable: source health/)).toBeInTheDocument();
  });

  it('renders a read-only viewer surface and forwards readOnly to the inspector', () => {
    mocks.signalRole = 'viewer';
    setHook({
      sources: [{ key: 'cloudwatch', kind: 'alerts', name: 'CloudWatch', enabled: true }],
      delivery: { jira_project: 'SIG', mode: 'shadow' },
    });
    renderPage();

    expect(mocks.useSignalIntegrations).toHaveBeenCalledWith({ admin: false });
    expect(screen.getByText(/Read-only workstation view/)).toBeInTheDocument();
    expect(screen.queryByTestId('aws-stack-wizard')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /CloudWatch/ }));
    expect(mocks.integrationCardCalls.at(-1).readOnly).toBe(true);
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
    renderPage();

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

  // ---- Stage 3 · Correlate — live engine story -----------------------------

  const capabilityChip = (key) => document.querySelector(`[data-capability="${key}"]`);

  it('renders the deterministic Stage 3 story with every capability chip muted when no flagged fields are present', async () => {
    setHook({
      sources: [{ key: 'cloudwatch', name: 'CloudWatch', enabled: true }],
      delivery: {},
      overview: { ingested: 12, correlated_groups: 3, suppressed: 9 },
    });
    renderPage();

    // Live decision core: weighted sum + attach threshold from config.
    expect(await screen.findByText('weighted sum ≥ 0.60 · live config')).toBeInTheDocument();
    expect(screen.getByText('Decision · deterministic')).toBeInTheDocument();
    expect(screen.getByText('attach threshold')).toBeInTheDocument();
    expect(screen.getByText('root-cause signature')).toBeInTheDocument();

    // All six capability chips render, all muted — a correct flags-off state.
    expect(screen.getByText('Engine capabilities')).toBeInTheDocument();
    for (const key of [
      'coverage',
      'ordered_chains',
      'proximity',
      'calibration',
      'index',
      'signature',
    ]) {
      expect(capabilityChip(key)).not.toBeNull();
      expect(capabilityChip(key).dataset.state).toBe('off');
    }
    expect(screen.getByText('signature · exact')).toBeInTheDocument();

    // No advisory panel and no coverage tiles — absent fields, not fake zeros.
    expect(screen.queryByText('Learning layer')).not.toBeInTheDocument();
    expect(screen.queryByText('Unclassified')).not.toBeInTheDocument();
    expect(screen.queryByText('Low coverage')).not.toBeInTheDocument();
  });

  it('names the Atlas knowledge source on the Correlate card from the live topology payload', async () => {
    mocks.signalTopology.mockResolvedValue({
      edges: [
        {
          service: 'g',
          depends_on: 'c',
          source: 'atlas',
          observed: true,
          confidence: 0.9,
          last_seen: '2026-07-21T09:00:00Z',
        },
        {
          service: 'c',
          depends_on: 'd',
          source: 'atlas',
          observed: true,
          confidence: 0.7,
          last_seen: '2026-07-21T10:00:00Z',
        },
        { service: 'g', depends_on: 'd', source: 'config', pinned: true, confidence: 1 },
      ],
    });
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {} });
    renderPage();
    expect(await screen.findByText('Knowledge source · Atlas')).toBeInTheDocument();
    expect(screen.getByText(/2 atlas-ratified · 1 pinned · 2 observed/)).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText(/confidence decays over the edge-TTL half-life/)).toBeInTheDocument();
    // No /meta discovery_refresh on this engine → the refresh line is absent.
    expect(screen.queryByText('last discovery refresh')).not.toBeInTheDocument();
  });

  it('hides the knowledge block when topology fails, shows the honest zero when no atlas edges', async () => {
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {} });
    const { unmount } = renderPage();
    await screen.findByText('Decision · deterministic');
    expect(screen.queryByText('Knowledge source · Atlas')).not.toBeInTheDocument();
    unmount();

    mocks.signalTopology.mockResolvedValue({
      edges: [
        { service: 'g', depends_on: 'c', source: 'runtime', observed: true, confidence: 0.5 },
      ],
    });
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {} });
    renderPage();
    expect(await screen.findByText('Knowledge source · Atlas')).toBeInTheDocument();
    expect(screen.getByText(/no Atlas-derived edges ratified yet/)).toBeInTheDocument();
  });

  it('labels the decision core with engine defaults when config is unavailable', async () => {
    mocks.signalConfig.mockRejectedValue(new Error('config unreachable'));
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {} });
    renderPage();
    expect(await screen.findByText('weighted sum ≥ 0.60 · engine defaults')).toBeInTheDocument();
  });

  it('lights capability chips, coverage tiles and the advisory bands when the engine emits flagged fields', async () => {
    mocks.signalConfig.mockResolvedValue({
      weights: { signature: 0.4, topology: 0.25, causal: 0.2, change: 0.1, temporal: 0.05 },
      attach_threshold: 0.72,
    });
    mocks.signalEvents.mockResolvedValue({
      events: [
        {
          event_id: 'e1',
          coverage: 0.65,
          confidence: 0.93,
          confidence_band: 'auto_merge',
          template_id: 'tpl-9',
          dimensions: { topology: 0.45 },
        },
        { event_id: 'e2', confidence: 0.55, confidence_band: 'suggest' },
        { event_id: 'e3', confidence: 0.2 },
      ],
    });
    setHook({
      sources: [{ key: 'cloudwatch', name: 'CloudWatch', enabled: true }],
      delivery: {},
      overview: { ingested: 40, unclassified: 4, low_coverage: 2 },
    });
    renderPage();

    expect(await screen.findByText('weighted sum ≥ 0.72 · live config')).toBeInTheDocument();

    // Evidence-backed chips light; the unobservable ones stay muted.
    expect(capabilityChip('coverage').dataset.state).toBe('on');
    expect(capabilityChip('proximity').dataset.state).toBe('on');
    expect(capabilityChip('calibration').dataset.state).toBe('on');
    expect(capabilityChip('signature').dataset.state).toBe('on');
    expect(screen.getByText('signature · template')).toBeInTheDocument();
    expect(capabilityChip('ordered_chains').dataset.state).toBe('off');
    expect(capabilityChip('index').dataset.state).toBe('off');

    // Coverage counters surface as outcome tiles only because they exist.
    expect(screen.getByText('Unclassified')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Low coverage')).toBeInTheDocument();

    // Advisory panel: band distribution in the muted advisory treatment,
    // explicitly subordinate to the deterministic decision.
    expect(screen.getByText('Learning layer')).toBeInTheDocument();
    expect(screen.getByText('Confidence bands')).toBeInTheDocument();
    expect(screen.getByText('3/3 recent events')).toBeInTheDocument();
    expect(screen.getByText('auto-merge')).toBeInTheDocument();
    expect(screen.getByText('suggest')).toBeInTheDocument();
    expect(screen.getByText('low')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Advisory only — merges are decided by the deterministic weighted sum above.'
      )
    ).toBeInTheDocument();
    // Proposals endpoint unavailable in this fixture — no proposals row.
    expect(screen.queryByText('Pending rule proposals')).not.toBeInTheDocument();
  });

  it('surfaces the pending rule-proposal count with a review link into the Correlation admin view', async () => {
    mocks.signalProposals.mockResolvedValue({
      proposals: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
    });
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {} });
    renderPage();

    expect(await screen.findByText('Pending rule proposals')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(mocks.signalProposals).toHaveBeenCalledWith({ status: 'pending' });
    const review = screen.getByRole('link', { name: 'Review' });
    expect(review).toHaveAttribute('href', '/signal/correlation');
    // Advisory framing wraps the discovery queue too.
    expect(screen.getByText('Learning layer')).toBeInTheDocument();
  });

  it('drives capability chips authoritatively from /meta, lighting ordered chains + index and true-zero coverage tiles', async () => {
    mocks.signalMeta.mockResolvedValue({
      instance_id: 'stg01',
      correlation_capabilities: {
        index: true,
        coverage: true,
        ordered_chains: true,
        proximity: true,
        calibration: true,
        signature_mode: 'template',
      },
    });
    setHook({
      sources: [{ key: 'cloudwatch', name: 'CloudWatch', enabled: true }],
      delivery: {},
      // No unclassified/low_coverage counters — with coverage reported ON these
      // are TRUE zeros, so the tiles must render 0 instead of hiding.
      overview: { ingested: 5 },
    });
    renderPage();

    expect(await screen.findByText('signature · template')).toBeInTheDocument();
    for (const key of [
      'coverage',
      'ordered_chains',
      'proximity',
      'calibration',
      'index',
      'signature',
    ]) {
      expect(capabilityChip(key).dataset.state).toBe('on');
      expect(capabilityChip(key).dataset.source).toBe('reported');
    }

    expect(screen.getByText('Unclassified').parentElement).toHaveTextContent('0');
    expect(screen.getByText('Low coverage').parentElement).toHaveTextContent('0');
  });

  it('shows the proposal count without the admin review link for read-only viewers', async () => {
    mocks.signalRole = 'viewer';
    mocks.signalProposals.mockResolvedValue({ proposals: [{ id: 'p1' }] });
    setHook({ sources: [{ key: 'cloudwatch', enabled: true }], delivery: {} });
    renderPage();

    expect(await screen.findByText('Pending rule proposals')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Review' })).not.toBeInTheDocument();
  });
});
