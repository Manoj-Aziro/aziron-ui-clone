// Tests for the proto-final incident console port: command bar, "What
// happened" strip, fingerprint rail, verdict stack, evidence ledger tabs,
// and the Atlas code-intelligence layer (corroboration strip, code-context
// rail, latest-collection evidence filter, honest empty states).
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalIncidentDetail: vi.fn(),
  useSignalRuntime: vi.fn(),
  codesites: vi.fn(),
  ack: vi.fn(),
  resolve: vi.fn(),
  refreshEvidence: vi.fn(),
  loadPostmortem: vi.fn(),
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useParams: () => ({ id: 'INC-1' }) };
});

vi.mock('@/pages/Signal/hooks/useSignalIncidentDetail', () => ({
  useSignalIncidentDetail: (id) => mocks.useSignalIncidentDetail(id),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: { codesites: (...args) => mocks.codesites(...args) },
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => mocks.useSignalRuntime(),
}));

import SignalIncidentDetail from '../SignalIncidentDetail';

const atlasRecord = (overrides) => ({
  id: `ev-${Math.random().toString(36).slice(2, 8)}`,
  collection_id: 'C2',
  provider: 'atlas',
  observed_at: '2026-07-03T09:30:00Z',
  status: 'ok',
  ...overrides,
});

const BASE_INCIDENT = {
  id: 'INC-1',
  title: 'orders-db saturation',
  state: 'quiet',
  severity: 'P1',
  service: 'checkout-service',
  environment: 'stg01',
  opened_at: '2026-07-03T09:15:30Z',
  last_event_at: '2026-07-03T09:20:00Z',
  event_count: 42,
  suppressed_count: 41,
  reopen_count: 1,
  sources: ['cloudwatch', 'prometheus'],
  signature_hash: 'abcdef1234567890',
  rca: { confidence: 60, pending: true },
  agent_loop: [{ title: 'Dedup gate', kind: 'pass', result: 'no matching open incident' }],
  events: [
    {
      event_id: 'evt-1',
      class: 'conn_pool_exhausted',
      service: 'checkout-service',
      source: 'cloudwatch',
      observed_at: '2026-07-03T09:15:00Z',
      decision: 'observed',
      dimensions: { signature: 1, topology: 0.9, temporal: 0.6 },
    },
  ],
  lifecycle: [
    { at: '2026-07-03T09:18:00Z', from: 'open', to: 'quiet' },
    { at: '2026-07-03T09:19:00Z', from: 'quiet', to: 'open' },
    { at: '2026-07-03T09:25:00Z', from: 'open', to: 'quiet' },
  ],
  evidence: [],
};

function setHook(overrides = {}) {
  mocks.useSignalIncidentDetail.mockReturnValue({
    incident: BASE_INCIDENT,
    loading: false,
    error: null,
    pendingAction: null,
    postmortem: '',
    postmortemLoading: false,
    loadPostmortem: mocks.loadPostmortem,
    resolutionGate: null,
    ack: mocks.ack,
    resolve: mocks.resolve,
    refreshEvidence: mocks.refreshEvidence,
    ...overrides,
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SignalIncidentDetail />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  // Remediation is role-gated; default the suite to a responder so the gate
  // itself is what the action tests exercise, not the role check.
  mocks.useSignalRuntime.mockReturnValue({ role: 'responder' });
  mocks.codesites.mockResolvedValue({
    catalog_configured: true,
    repo: 'aziron-mesh',
    mapped: true,
    sites: [
      {
        service: 'checkout-service',
        file: 'services/checkout/main.go',
        line: 158,
        function: 'writeOrder',
        signal_class: 'conn_pool_exhausted',
      },
    ],
  });
});

describe('SignalIncidentDetail (proto-final console)', () => {
  it('shows the loading skeleton before the incident arrives', () => {
    setHook({ incident: null, loading: true });
    const { container } = renderPage();
    expect(
      container.querySelectorAll('[data-slot="skeleton"], .animate-pulse').length
    ).toBeGreaterThan(0);
  });

  it('shows the unavailable state on error', () => {
    setHook({ incident: null, error: new Error('no such incident') });
    renderPage();
    expect(screen.getByText('Incident unavailable')).toBeInTheDocument();
    expect(screen.getByText(/no such incident/)).toBeInTheDocument();
  });

  it('renders the command bar identity, chips, and title', () => {
    setHook();
    renderPage();
    expect(screen.getByText('INC-1')).toBeInTheDocument();
    expect(screen.getByText('P1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('orders-db saturation');
    expect(screen.getByText(/QUIET · reopened ×1/)).toBeInTheDocument();
  });

  it('tells the whole storm as plain-language moments from the lifecycle', () => {
    setHook();
    renderPage();
    expect(screen.getByText('What happened')).toBeInTheDocument();
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.getByText('REOPENED')).toBeInTheDocument();
    expect(screen.getByText(/one ticket, zero duplicates/)).toBeInTheDocument();
  });

  it('renders the fingerprint rail with dims, funnel, and identity', () => {
    setHook();
    renderPage();
    expect(screen.getByText('Why these grouped')).toBeInTheDocument();
    expect(screen.getAllByText('signature').length).toBeGreaterThan(0);
    expect(screen.getByText('suppressed')).toBeInTheDocument();
    expect(screen.getByText('page-outs avoided')).toBeInTheDocument();
    expect(screen.getByText('97.6%')).toBeInTheDocument(); // 41 of 42
  });

  it('marks an unverified hypothesis and its gate distance', () => {
    setHook();
    renderPage();
    expect(screen.getByText('UNVERIFIED')).toBeInTheDocument();
    expect(screen.getAllByText('60%').length).toBeGreaterThan(0); // meter + ticker
    expect(screen.getByText(/10 pts below gate/)).toBeInTheDocument();
    expect(screen.getByText(/organic \/ infra cause/)).toBeInTheDocument();
  });

  it('locks Resolve and explains why when the gate blocks resolution', () => {
    setHook({
      resolutionGate: {
        can_resolve: false,
        reason: 'recovery is not corroborated',
        checks: [
          { id: 'recovery', title: 'Recovery corroborated', status: 'failed', detail: 'no proof' },
        ],
      },
    });
    renderPage();
    expect(screen.getByText('RESOLUTION BLOCKED')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resolve/ })).toBeDisabled();
    expect(screen.getByText('recovery is not corroborated')).toBeInTheDocument();
    expect(screen.getByText('Recovery corroborated')).toBeInTheDocument();
  });

  it('acks through the hook', () => {
    setHook();
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Ack' }));
    expect(mocks.ack).toHaveBeenCalled();
  });

  describe('Atlas code intelligence layer', () => {
    it('renders the code-context rail from the codesites API', async () => {
      setHook();
      renderPage();
      await waitFor(() => expect(screen.getByText('main.go:158')).toBeInTheDocument());
      expect(mocks.codesites).toHaveBeenCalledWith('checkout-service');
      expect(screen.getByText('aziron-mesh')).toBeInTheDocument();
    });

    it('renders the honest state when the catalog is unconfigured', async () => {
      mocks.codesites.mockResolvedValue({ catalog_configured: false, sites: [] });
      setHook();
      renderPage();
      await waitFor(() =>
        expect(screen.getByText(/Code-site catalog not configured/)).toBeInTheDocument()
      );
    });

    it('shows the corroboration strip when a clean change scan lands', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          evidence: [
            atlasRecord({
              query_type: 'code_change_scan',
              summary: 'no code change indexed',
              result: JSON.stringify({
                results_count: 1,
                results: [
                  {
                    finding: 'no_code_changes_in_window',
                    repo: 'aziron-mesh',
                    indexed_changes: [],
                  },
                ],
              }),
            }),
          ],
        },
      });
      renderPage();
      expect(screen.getByText('Code graph corroborates a non-change cause')).toBeInTheDocument();
      expect(screen.getByText(/Nothing to roll back/)).toBeInTheDocument();
      expect(screen.getByText('ATLAS · advisory')).toBeInTheDocument();
    });

    it('surfaces in-window commits to inspect before rollback', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          evidence: [
            atlasRecord({
              query_type: 'code_change_scan',
              result: JSON.stringify({
                results_count: 1,
                results: [
                  {
                    finding: 'code_changes_in_window',
                    repo: 'aziron-mesh',
                    indexed_changes: [{ snapshot_id: 'snap-1', commit_sha: 'abc123def456' }],
                  },
                ],
              }),
            }),
          ],
        },
      });
      renderPage();
      expect(screen.getByText(/1 change\(s\) indexed inside the window/)).toBeInTheDocument();
      expect(screen.getByText('abc123def')).toBeInTheDocument();
    });

    it('renders the no-linked-repository honest state inline', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          evidence: [
            atlasRecord({
              query_type: 'code_change_scan',
              status: 'unavailable',
              summary: 'checkout-service has no linked repository',
              error: 'add repo: to the service catalog entry to enable code change scans',
            }),
          ],
        },
      });
      renderPage();
      expect(screen.getByText(/has no linked repository/)).toBeInTheDocument();
    });

    it('renders the impact verdict as the primary strip state with commit and symbol chips', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          evidence: [
            atlasRecord({
              query_type: 'code_incident_impact',
              summary: 'anchored commit touches code',
              result: JSON.stringify({
                results_count: 1,
                results: [
                  {
                    finding: 'change_intersects',
                    repo: 'aziron-mesh',
                    commit: 'abc123def456',
                    changed_symbols: [
                      {
                        symbol: 'reserveAudit',
                        file: 'services/inventory/main.go',
                        line: 210,
                        owner: '@team-inventory',
                      },
                    ],
                  },
                ],
              }),
            }),
          ],
        },
      });
      renderPage();
      expect(
        screen.getByText(/Code causality confirmed — the anchored commit reaches the failing path/)
      ).toBeInTheDocument();
      expect(screen.getByText('abc123def')).toBeInTheDocument();
      expect(screen.getByText(/reserveAudit · main.go:210/)).toBeInTheDocument();
      expect(screen.getByText(/suspect: @team-inventory/)).toBeInTheDocument();
    });

    it('renders the against-rollback impact state', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          evidence: [
            atlasRecord({
              query_type: 'code_incident_impact',
              result: JSON.stringify({
                results_count: 1,
                results: [
                  {
                    finding: 'change_no_intersection',
                    repo: 'aziron-mesh',
                    commit: 'ddd444eee555',
                  },
                ],
              }),
            }),
          ],
        },
      });
      renderPage();
      expect(screen.getByText(/argues against rollback/)).toBeInTheDocument();
    });

    it('lists code evidence separately and only from the latest collection', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          evidence: [
            atlasRecord({
              collection_id: 'C1',
              observed_at: '2026-07-03T09:20:00Z',
              query_type: 'code_freshness',
              summary: 'stale collection record',
            }),
            atlasRecord({
              collection_id: 'C2',
              observed_at: '2026-07-03T09:30:00Z',
              query_type: 'code_freshness',
              summary: 'Atlas code graph reachable',
            }),
            atlasRecord({
              collection_id: 'C2',
              observed_at: '2026-07-03T09:30:00Z',
              provider: 'aziron-mcp',
              query_type: 'metrics',
              status: 'unavailable',
              summary: 'SIGNAL_MCP_URL is not configured',
            }),
          ],
        },
      });
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: /Evidence/ }));
      expect(screen.getByText(/Code evidence · local/)).toBeInTheDocument();
      expect(screen.getByText('Atlas code graph reachable')).toBeInTheDocument();
      expect(screen.queryByText('stale collection record')).not.toBeInTheDocument();
      expect(screen.getByText('PROVIDER EVIDENCE DEGRADED')).toBeInTheDocument();
      expect(screen.getByText(/Code evidence runs on the local Atlas graph/)).toBeInTheDocument();
    });
  });

  it('switches to the agent tab and renders replayable steps', () => {
    setHook();
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Agent/ }));
    expect(screen.getByText('Dedup gate')).toBeInTheDocument();
    expect(screen.getByText(/recorded live/)).toBeInTheDocument();
  });

  it('renders the stat ticker with the wiki pointer', () => {
    setHook();
    renderPage();
    expect(screen.getByText('correlated events')).toBeInTheDocument();
    expect(screen.getByText('Engineering Wiki')).toBeInTheDocument();
  });
});

// ── Story view (proto-b) ────────────────────────────────────────────────────
// The cockpit answers "what do I do now"; Story answers "what happened and
// what proved it", and carries the human-approval gate for remediation.
describe('Story view — narrative spine, Atlas receipts, remediation gate', () => {
  const showStory = () => fireEvent.click(screen.getByRole('tab', { name: 'Story' }));

  const codeContextRecord = (overrides = {}) =>
    atlasRecord({
      query_type: 'code_context',
      summary: '12 cited code span(s) for checkout-service in ~2064 tokens',
      result: JSON.stringify({
        results_count: 1,
        results: [
          {
            finding: 'code_context_resolved',
            repo: 'aziron-mesh',
            estimated_tokens: 2064,
            citation_count: 12,
            citations: [
              {
                path: 'services/checkout/main.go',
                start_line: 82,
                symbol: 'handleCheckout',
                kind: 'function',
              },
            ],
            ...overrides,
          },
        ],
      }),
    });

  it('renders the chapter spine and folds the noise story into it', () => {
    setHook();
    renderPage();
    showStory();
    expect(screen.getByText('Detected')).toBeInTheDocument();
    expect(screen.getByText(/41 alerts became zero extra pages/)).toBeInTheDocument();
    // 41 of 83 ingested were suppressed.
    expect(screen.getByText('49.4%')).toBeInTheDocument();
  });

  it('numbers chapters without gaps when optional chapters are absent', () => {
    // No reopens and no actions → Breathed and Remediated must not appear, and
    // the remaining chapters must still read 1..5.
    setHook({ incident: { ...BASE_INCIDENT, reopen_count: 0, actions: [] } });
    renderPage();
    showStory();
    expect(screen.queryByText(/Breathed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Remediated/)).not.toBeInTheDocument();
    expect(screen.getByText('chapter 5')).toBeInTheDocument();
    expect(screen.queryByText('chapter 6')).not.toBeInTheDocument();
  });

  it('leads the Atlas chapter with what the graph answer cost', () => {
    setHook({ incident: { ...BASE_INCIDENT, evidence: [codeContextRecord()] } });
    renderPage();
    showStory();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('cited code spans')).toBeInTheDocument();
    expect(screen.getByText('~2,064')).toBeInTheDocument();
    expect(screen.getByText('tokens of context')).toBeInTheDocument();
    expect(screen.getByText('All 1 citations')).toBeInTheDocument();
  });

  // The catalog is the server's answer (available_actions); the UI must render
  // it verbatim and must not recompute gates or invent options.
  const action = (overrides) => ({
    name: 'rollback',
    level: 'L3 · approval required',
    executable: true,
    available: true,
    summary: 'Revert the anchored change through its own pipeline.',
    target: 'build #1784542656',
    ...overrides,
  });

  it('renders the server-supplied lock reason verbatim', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        available_actions: [
          action({ available: false, reason: 'needs RCA confidence ≥ 90% (have 60%)' }),
        ],
      },
    });
    renderPage();
    showStory();
    expect(screen.getByText('needs RCA confidence ≥ 90% (have 60%)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Execute/ })).toBeDisabled();
  });

  it('dispatches the action the server named when it is available', () => {
    const runAction = vi.fn();
    setHook({
      incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] },
      runAction,
    });
    renderPage();
    showStory();
    const button = screen.getByRole('button', { name: /Execute/ });
    expect(button).toBeEnabled();
    // The unbounded build ref renders beside the button, never inside its label.
    expect(screen.getByTitle('build #1784542656')).toBeInTheDocument();
    fireEvent.click(button);
    expect(runAction).toHaveBeenCalledWith('rollback');
  });

  it('distinguishes an executable action from an audited simulation', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        available_actions: [
          action({ name: 'rollback', executable: true }),
          action({ name: 'restart', executable: false, target: 'deploy/checkout-service' }),
        ],
      },
    });
    renderPage();
    showStory();
    expect(screen.getByRole('button', { name: /Execute/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Simulate/ })).toBeInTheDocument();
  });

  it('offers nothing when the engine supplies no catalog', () => {
    setHook({ incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [] } });
    renderPage();
    showStory();
    expect(screen.queryByRole('button', { name: /Execute|Simulate/ })).not.toBeInTheDocument();
    expect(screen.getByText(/no remediation actions for/)).toBeInTheDocument();
  });

  it('offers no remediation to a viewer, and says why', () => {
    mocks.useSignalRuntime.mockReturnValue({ role: 'viewer' });
    setHook({
      incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] },
    });
    renderPage();
    showStory();
    expect(screen.queryByRole('button', { name: /Execute|Simulate/ })).not.toBeInTheDocument();
    expect(screen.getByText(/requires the responder or admin role/)).toBeInTheDocument();
  });

  it('shows the executed action and its verification outcome', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        actions: [
          {
            name: 'rollback',
            status: 'verified',
            by: 'dominic@aziro.com',
            at: '2026-07-03T09:40:00Z',
            detail: 'executed via action runner',
          },
        ],
      },
    });
    renderPage();
    showStory();
    expect(screen.getByText(/Remediated — a human approved/)).toBeInTheDocument();
    expect(screen.getByText('verified')).toBeInTheDocument();
    expect(screen.getByText(/dominic@aziro\.com/)).toBeInTheDocument();
  });
});
