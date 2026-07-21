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
  config: vi.fn(),
  workstations: vi.fn(),
  ack: vi.fn(),
  resolve: vi.fn(),
  refreshEvidence: vi.fn(),
  loadPostmortem: vi.fn(),
  recordResolutionOutcome: vi.fn(),
  reloadResolutionLearning: vi.fn(),
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useParams: () => ({ id: 'INC-1' }) };
});

vi.mock('@/pages/Signal/hooks/useSignalIncidentDetail', () => ({
  useSignalIncidentDetail: (id) => mocks.useSignalIncidentDetail(id),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    codesites: (...args) => mocks.codesites(...args),
    config: (...args) => mocks.config(...args),
    workstations: (...args) => mocks.workstations(...args),
  },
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
    resolutionLearning: null,
    resolutionLearningLoading: false,
    resolutionLearningError: null,
    recordResolutionOutcome: mocks.recordResolutionOutcome,
    reloadResolutionLearning: mocks.reloadResolutionLearning,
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
  // The Story's score formula reads the RUNNING engine's tuning.
  mocks.config.mockResolvedValue({
    weights: { signature: 0.4, topology: 0.25, causal: 0.2, change: 0.1, temporal: 0.05 },
    attach_threshold: 0.6,
  });
  mocks.workstations.mockResolvedValue({
    workstations: [
      { id: 'default', name: 'Default workstation' },
      { id: 'uc-a', name: 'uc-a · alert-storm' },
      { id: 'uc-b', name: 'uc-b · streaming-rca' },
      { id: 'uc-c', name: 'uc-c · deploy-verification' },
    ],
  });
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
                    snapshot_id: 'ab12ef34cd56',
                    changed_symbols: [
                      {
                        symbol: 'reserveAudit',
                        file: 'services/inventory/main.go',
                        line: 210,
                        owner: '@team-inventory',
                      },
                    ],
                    intersecting_paths: [['reserveAudit', 'getOrder', 'handleOrders']],
                    untested_changed: ['reserveAudit'],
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
      // W1.2 receipts: explicit verdict badge + snapshot receipt chip.
      expect(screen.getByText('CODE ✓ CORROBORATED')).toBeInTheDocument();
      expect(screen.getByText('snapshot ab12ef34')).toBeInTheDocument();
      // W1.1 owner provenance: the chip names its source, not just a handle.
      expect(
        screen.getByText(/@team-inventory — CODEOWNERS of changed main.go/)
      ).toBeInTheDocument();
      // W1.2 call path: hops joined, file:line only on the changed hop.
      expect(screen.getByText(/call path — how the change reaches/)).toBeInTheDocument();
      expect(screen.getByText('reserveAudit (main.go:210)')).toBeInTheDocument();
      expect(screen.getByText('getOrder')).toBeInTheDocument();
      expect(screen.getByText('handleOrders')).toBeInTheDocument();
      // W1.2 untested-change warning with the snapshot receipt.
      expect(
        screen.getByText(
          /untested change: reserveAudit — changed in abc123def with no covering test \(Atlas snapshot ab12ef34\)/
        )
      ).toBeInTheDocument();
    });

    it('omits call-path and untested blocks when the impact record lacks those fields', () => {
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
                    finding: 'change_intersects',
                    repo: 'aziron-mesh',
                    commit: 'abc123def456',
                    changed_symbols: [
                      { symbol: 'reserveAudit', file: 'services/inventory/main.go', line: 210 },
                    ],
                  },
                ],
              }),
            }),
          ],
        },
      });
      renderPage();
      expect(screen.getByText('CODE ✓ CORROBORATED')).toBeInTheDocument();
      expect(screen.queryByText(/call path — how the change reaches/)).not.toBeInTheDocument();
      expect(screen.queryByText(/untested change:/)).not.toBeInTheDocument();
      expect(screen.queryByText(/snapshot /)).not.toBeInTheDocument();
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

    it('shows the consumed verdict row and flags a verdict that flipped since synthesis', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          rca: {
            confidence: 66,
            pending: false,
            code_verdict: 'change_intersects',
            synthesized_at: '2026-07-03T09:32:08Z',
          },
          change_anchor: {
            kind: 'deploy',
            source: 'jenkins',
            ref: 'build#143',
            service: 'checkout-service',
            at: '2026-07-03T09:10:00Z',
            commit_sha: 'abc123def456',
          },
          evidence: [
            atlasRecord({
              query_type: 'code_incident_impact',
              result: JSON.stringify({
                results_count: 1,
                results: [
                  {
                    finding: 'change_no_intersection',
                    repo: 'aziron-mesh',
                    commit: 'abc123def456',
                  },
                ],
              }),
            }),
          ],
        },
      });
      renderPage();
      // The verdict the RCA consumed (from rca.code_verdict)…
      expect(screen.getByText('CODE ✓ CORROBORATED')).toBeInTheDocument();
      expect(screen.getByText(/consumed at synthesis/)).toBeInTheDocument();
      // …and the newest record disagrees → honesty chip.
      expect(
        screen.getByText(/verdict changed since synthesis — re-analysis pending/)
      ).toBeInTheDocument();
    });

    it('renders the confidence arithmetic only when the factors sum to the total', () => {
      const factors = [
        { label: 'base', delta: 55 },
        { label: 'change anchor · contradicted by code', delta: -10 },
        { label: 'causal chain 3/4 steps', delta: 12 },
        { label: 'source diversity 2', delta: 4 },
        { label: 'event volume', delta: 5 },
      ];
      setHook({
        incident: {
          ...BASE_INCIDENT,
          rca: { confidence: 66, pending: false, confidence_factors: factors },
        },
      });
      const { unmount } = renderPage();
      expect(screen.getByText('confidence breakdown')).toBeInTheDocument();
      expect(screen.getByText(/55 base/)).toBeInTheDocument();
      expect(screen.getByText(/10 change anchor · contradicted by code/)).toBeInTheDocument();
      expect(screen.getByText('= 66')).toBeInTheDocument();
      unmount();

      // Factors that do NOT sum to the recorded total are refused, not shown.
      setHook({
        incident: {
          ...BASE_INCIDENT,
          rca: { confidence: 90, pending: false, confidence_factors: factors },
        },
      });
      renderPage();
      expect(screen.queryByText('confidence breakdown')).not.toBeInTheDocument();
      expect(
        screen.getByText(/confidence breakdown inconsistent with the recorded total — not shown/)
      ).toBeInTheDocument();
    });

    it('renders no arithmetic when the engine sent no factors', () => {
      setHook();
      renderPage();
      expect(screen.queryByText('confidence breakdown')).not.toBeInTheDocument();
      expect(screen.queryByText(/inconsistent with the recorded total/)).not.toBeInTheDocument();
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

  describe('Seen before — institutional memory (verdict 05)', () => {
    it('renders incident.similar as links with score and the outcome sentence verbatim', () => {
      setHook({
        incident: {
          ...BASE_INCIDENT,
          similar: [
            {
              id: 'INC-0871',
              title: 'Checkout latency after pool change',
              score: 0.72,
              outcome: 'resolved in 12m30s by alice — rollback build #142',
            },
            {
              id: 'INC-0644',
              title: 'Payment retries exhausting pool',
              score: 0.61,
              outcome: 'still open',
            },
          ],
        },
      });
      renderPage();
      expect(screen.getByText('Seen before — institutional memory')).toBeInTheDocument();
      const link = screen.getByRole('link', { name: /INC-0871/ });
      expect(link).toHaveAttribute('href', '/signal/incidents/INC-0871');
      expect(screen.getByText('72% similar')).toBeInTheDocument();
      expect(
        screen.getByText('resolved in 12m30s by alice — rollback build #142')
      ).toBeInTheDocument();
      // Governance receipt: advisory, never a merge input.
      expect(screen.getByText(/advisory — never a merge input/)).toBeInTheDocument();
    });

    it('states the honest empty line when neither similar refs nor learning exist', () => {
      setHook();
      renderPage();
      expect(
        screen.getByText(/No resembling past incident is on record for this service/)
      ).toBeInTheDocument();
    });

    it('mounts ResolutionLearningCard when the hook has a learning snapshot', async () => {
      const { normalizeResolutionLearning } = await import('@/lib/signal/resolutionLearning');
      setHook({
        resolutionLearning: normalizeResolutionLearning({ knowledge_gap: true }, BASE_INCIDENT),
      });
      renderPage();
      expect(screen.getByText('Resolution learning')).toBeInTheDocument();
      expect(
        screen.queryByText(/No resembling past incident is on record for this service/)
      ).not.toBeInTheDocument();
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
    // event_count (42) already includes the 41 suppressed — the ratio is
    // 41/42, NOT 41/(42+41). Double-counting here understated the noise
    // reduction and disagreed with the cockpit funnel.
    // The Story chapter and the cockpit noise funnel must agree — they read the
    // same two fields, and disagreeing (122/39.3% vs 74/64.9%) was the bug.
    expect(screen.getAllByText('97.6%').length).toBeGreaterThan(0);
    expect(screen.queryByText('49.4%')).not.toBeInTheDocument();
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
    // Story-unique chapter heading; the run status/actor now also render in the
    // cockpit transcript row, so assert those with getAllByText.
    expect(screen.getByText(/Remediated — a human approved/)).toBeInTheDocument();
    expect(screen.getAllByText('verified').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/dominic@aziro\.com/).length).toBeGreaterThan(0);
  });

  it('inserts the Seen-before chapter only when similar refs exist, shifting numbers gaplessly', () => {
    // Without similar: detected/correlated/investigated/code/move = 5 chapters.
    setHook({ incident: { ...BASE_INCIDENT, reopen_count: 0, actions: [] } });
    const { unmount } = renderPage();
    showStory();
    // The story chapter (not the cockpit's hidden section-05 heading).
    expect(screen.queryByText(/Seen before — \d+ resembling/)).not.toBeInTheDocument();
    expect(screen.getByText('chapter 5')).toBeInTheDocument();
    unmount();

    setHook({
      incident: {
        ...BASE_INCIDENT,
        reopen_count: 0,
        actions: [],
        similar: [
          { id: 'INC-0871', title: 'Pool change latency', score: 0.72, outcome: 'still open' },
        ],
      },
    });
    renderPage();
    showStory();
    expect(screen.getByText('Seen before — 1 resembling past incident')).toBeInTheDocument();
    expect(screen.getByText('chapter 6')).toBeInTheDocument();
    // Outcome sentence verbatim, in the story spine too.
    expect(screen.getAllByText('still open').length).toBeGreaterThan(0);
  });

  const impactEvidence = (finding = 'change_intersects') =>
    atlasRecord({
      query_type: 'code_incident_impact',
      result: JSON.stringify({
        results_count: 1,
        results: [
          {
            finding,
            repo: 'aziron-mesh',
            commit: 'abc123def456',
            snapshot_id: 'ab12ef34cd56',
            changed_symbols: [
              {
                symbol: 'reserveAudit',
                file: 'services/inventory/main.go',
                line: 210,
                owner: '@team-inventory',
              },
            ],
            intersecting_paths: [['reserveAudit', 'getOrder', 'handleOrders']],
            untested_changed: ['reserveAudit'],
          },
        ],
      }),
    });

  it('cites the code identity a rollback would revert, on the strip and on the card', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        evidence: [impactEvidence()],
        available_actions: [action({})],
      },
    });
    renderPage();
    showStory();
    // Grid-level Atlas strip names the change the remediation targets…
    expect(screen.getByText(/This remediation targets change/)).toBeInTheDocument();
    // …and the rollback card itself carries the symbol citation with the
    // untested marker (W1.4 grammar).
    expect(
      screen.getByText(/changed reserveAudit \(main.go:210, @team-inventory\), untested/)
    ).toBeInTheDocument();
  });

  it('warns on the remediation gate when Atlas contradicts the change hypothesis', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        evidence: [impactEvidence('change_no_intersection')],
        available_actions: [action({})],
      },
    });
    renderPage();
    showStory();
    expect(
      screen.getByText(/Atlas contradicts the change hypothesis — no code path from/)
    ).toBeInTheDocument();
    expect(screen.getByText(/rollback is not indicated/)).toBeInTheDocument();
    expect(screen.queryByText(/This remediation targets change/)).not.toBeInTheDocument();
  });
});

// ── Block 04 — the pause point (cockpit RecommendedActionCard) ───────────────
// The decision surface: recommendation (or its honest absence), the server
// action catalog with gates verbatim, and executed-run transcripts.
describe('Block 04 — the pause point (cockpit)', () => {
  const action = (overrides) => ({
    name: 'rollback',
    level: 'L3 · approval required',
    executable: true,
    available: true,
    summary: 'Revert the anchored change through its own pipeline.',
    target: 'build #1784542656',
    ...overrides,
  });

  it('renders the NOVEL state and the catalog when there is no recommendation', () => {
    setHook({ incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] } });
    renderPage();
    expect(screen.getByText('Never seen before — Signal waits for you')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Approve & execute/ })).toBeEnabled();
  });

  it('renders the RECOMMENDED state with precedent receipts and marks the action', () => {
    setHook({
      incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] },
      responsePlan: {
        preview: false,
        generated_by: 'signal-typed-runbook-compiler-v3',
        recommended_action: {
          status: 'recommended',
          action_name: 'rollback',
          basis: 'runbook_match+precedent',
          eligible: [
            {
              incident_id: 'KAN-12',
              score: 0.85,
              verification_status: 'verified',
              effectiveness: 'effective',
              match_reasons: ['same incident signature'],
            },
          ],
        },
      },
    });
    renderPage();
    expect(screen.getByText(/Recommended — seen before/)).toBeInTheDocument();
    expect(screen.getByText('1 verified precedent')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /KAN-12/ });
    expect(link).toHaveAttribute('href', '/signal/incidents/KAN-12');
    expect(screen.getByText('recommended')).toBeInTheDocument();
  });

  it('renders the REFUSED state verbatim on conflicting precedents', () => {
    setHook({
      incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] },
      responsePlan: {
        preview: false,
        recommended_action: {
          status: 'none',
          reason:
            'conflicting precedents recommend different steps (inspect, restart); refusing an ambiguous recommendation',
          context_only: [{ incident_id: 'KAN-9', verification_status: 'verified' }],
        },
      },
    });
    renderPage();
    expect(
      screen.getByText(/conflicting precedents recommend different steps/)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /KAN-9/ })).toBeInTheDocument();
  });

  it('renders the server lock reason verbatim and disables a gated action', () => {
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
    expect(screen.getByText('needs RCA confidence ≥ 90% (have 60%)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Approve & execute/ })).toBeDisabled();
  });

  it('dispatches the action the server named on approve', () => {
    const runAction = vi.fn();
    setHook({
      incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] },
      runAction,
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Approve & execute/ }));
    expect(runAction).toHaveBeenCalledWith('rollback');
  });

  it('labels a non-allowlisted action as an audited Simulate', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        available_actions: [action({ name: 'restart', executable: false, target: 'deploy/x' })],
      },
    });
    renderPage();
    expect(screen.getByRole('button', { name: /Simulate/ })).toBeInTheDocument();
  });

  it('reveals the pre-execution dossier on expand, with the wrong-rollback caution', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        change_anchor: { commit_sha: '029ee79c5abcdef12' },
        available_actions: [action({})],
        evidence: [
          atlasRecord({
            query_type: 'code_incident_impact',
            result: JSON.stringify({
              results: [{ finding: 'change_no_intersection', commit: '029ee79c5abcdef12' }],
            }),
          }),
        ],
      },
    });
    renderPage();
    expect(
      screen.queryByText(/rollback does not address the proven cause/)
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /what happens/ }));
    expect(screen.getByText(/what happens if you run this/)).toBeInTheDocument();
    expect(screen.getByText(/rollback does not address the proven cause/)).toBeInTheDocument();
  });

  it('gates the whole surface to a viewer with the role message', () => {
    mocks.useSignalRuntime.mockReturnValue({ role: 'viewer' });
    setHook({ incident: { ...BASE_INCIDENT, state: 'OPEN', available_actions: [action({})] } });
    renderPage();
    expect(
      screen.queryByRole('button', { name: /Approve & execute|Simulate/ })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/requires the responder or admin role/)).toBeInTheDocument();
  });

  it('renders executed-run transcripts with initiator and status', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        state: 'OPEN',
        available_actions: [],
        actions: [
          {
            id: 'INC-1-RUN-001',
            name: 'rollback',
            initiator_kind: 'human',
            by: 'dominic@aziro.com',
            status: 'verified',
            detail: 'executed via action runner',
            transcript_ref: '/runs/abc/log',
          },
        ],
      },
    });
    renderPage();
    expect(screen.getByText(/rollback — approved by dominic@aziro\.com/)).toBeInTheDocument();
    expect(screen.getByText('verified')).toBeInTheDocument();
    expect(screen.getByText(/execution transcript recorded/)).toBeInTheDocument();
  });
});

// ── Chapter 1 provenance ────────────────────────────────────────────────────
// The opening narrative must QUOTE the engine's recorded dedup decision, never
// assert one. An incident with a different origin (declared, adopted) or with
// no recorded gate must not be described as a clean duplicate-check miss.
describe('Story chapter 1 — narrative is derived, not asserted', () => {
  const showStory = () => fireEvent.click(screen.getByRole('tab', { name: 'Story' }));

  it("quotes the engine's recorded dedup-gate result", () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        agent_loop: [
          {
            kind: 'correlation',
            title: 'Dedup gate — no open incident',
            result: 'no match for signature 9b9a1e7fad… — proceeding to evidence gathering',
          },
        ],
      },
    });
    renderPage();
    showStory();
    // The same sentence also appears in the agent-loop chapter; chapter 1
    // quoting it is what matters, so assert presence rather than uniqueness.
    expect(
      screen.getAllByText(/no match for signature 9b9a1e7fad… — proceeding to evidence gathering/)
        .length
    ).toBeGreaterThan(0);
  });

  it('says so plainly when no dedup decision was recorded', () => {
    setHook({ incident: { ...BASE_INCIDENT, agent_loop: [] } });
    renderPage();
    showStory();
    expect(screen.getByText(/No dedup-gate decision is recorded/)).toBeInTheDocument();
    // and must NOT claim a clean miss it cannot evidence
    expect(screen.queryByText(/genuinely new fault/)).not.toBeInTheDocument();
  });

  it('describes a declared incident as declared, not correlation-opened', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        origin: { channel: 'jira', reporter: 'dominic@aziro.com' },
        agent_loop: [],
      },
    });
    renderPage();
    showStory();
    // "declared" is emphasised in its own element, so match the surrounding
    // sentence that only the declared branch produces.
    expect(screen.getByText(/rather than opened by correlation/)).toBeInTheDocument();
    expect(screen.getByText('declared')).toBeInTheDocument();
  });
});

// ── Chapter 2 scoring detail ────────────────────────────────────────────────
// The formula must be the ENGINE's arithmetic on a REAL fold, with weights read
// from the running config — never an average across events that scored
// differently, and never a UI copy of the weights.
describe('Story chapter 2 — the fold arithmetic', () => {
  const showStory = () => fireEvent.click(screen.getByRole('tab', { name: 'Story' }));

  const foldedIncident = {
    ...BASE_INCIDENT,
    events: [
      ...BASE_INCIDENT.events,
      {
        event_id: 'evt-fold-1',
        class: 'api_5xx',
        service: 'checkout-service',
        decision: 'suppressed',
        score: 0.655,
        observed_at: '2026-07-03T09:16:00Z',
        dimensions: { signature: 1, topology: 0.9, temporal: 0.6 },
      },
      {
        event_id: 'evt-fold-2',
        class: 'api_5xx',
        service: 'checkout-service',
        decision: 'suppressed',
        score: 0.655,
        observed_at: '2026-07-03T09:17:00Z',
        dimensions: { signature: 1, topology: 0.9, temporal: 0.6 },
      },
    ],
  };

  it("shows the engine's weighted sum for a real fold", async () => {
    setHook({ incident: foldedIncident });
    renderPage();
    await waitFor(() => expect(mocks.config).toHaveBeenCalled());
    showStory();
    // weights come from the mocked /config, values from the event itself
    expect(screen.getByText(/0\.40×/)).toBeInTheDocument();
    expect(screen.getByText(/0\.655/)).toBeInTheDocument();
    expect(screen.getByText(/0\.60 attach/)).toBeInTheDocument();
  });

  it('labels what each dimension score means and marks unscored ones', async () => {
    setHook({ incident: foldedIncident });
    renderPage();
    await waitFor(() => expect(mocks.config).toHaveBeenCalled());
    showStory();
    expect(screen.getByText(/exact match/)).toBeInTheDocument();
    expect(screen.getByText(/dependency edge/)).toBeInTheDocument();
    // causal and change were never scored — say so rather than showing 0.00
    expect(screen.getByText(/no chain/)).toBeInTheDocument();
    expect(screen.getByText(/no anchor/)).toBeInTheDocument();
  });

  it('lets the folded group be expanded to its member events', async () => {
    setHook({ incident: foldedIncident });
    renderPage();
    await waitFor(() => expect(mocks.config).toHaveBeenCalled());
    showStory();
    expect(screen.getByText(/Expand the ×2 group/)).toBeInTheDocument();
  });

  it('omits the formula entirely when the engine tuning is unavailable', async () => {
    mocks.config.mockRejectedValue(new Error('config unavailable'));
    setHook({ incident: foldedIncident });
    renderPage();
    showStory();
    // No weights means no formula — never fall back to hardcoded weights.
    await waitFor(() => expect(screen.queryByText(/0\.40×/)).not.toBeInTheDocument());
  });
});

// ── Proximity-scaled topology receipts ─────────────────────────────────────
// When proximity scoring discounts topology by Atlas edge confidence, the
// receipt must show the FACTORED form (0.9×factor), and the auxiliary keys
// must never render as scored dimensions of their own.
describe('Story chapter 2 — proximity-scaled topology', () => {
  const showStory = () => fireEvent.click(screen.getByRole('tab', { name: 'Story' }));

  it('renders the factored topology term with its Atlas edge confidence', async () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        events: [
          ...BASE_INCIDENT.events,
          {
            event_id: 'evt-prox',
            class: 'api_5xx',
            service: 'checkout-service',
            decision: 'suppressed',
            score: 0.62,
            observed_at: '2026-07-03T09:16:00Z',
            dimensions: { signature: 1, topology: 0.648, topology_proximity: 0.72, temporal: 0.6 },
          },
        ],
      },
    });
    renderPage();
    await waitFor(() => expect(mocks.config).toHaveBeenCalled());
    showStory();
    // The formula shows 0.9×0.72, not an opaque 0.65.
    expect(screen.getByText(/\(0\.9×0\.72\)/)).toBeInTheDocument();
    // The bar names its evidence source.
    expect(screen.getByText(/edge confidence 0\.72 \(atlas\)/)).toBeInTheDocument();
    // The auxiliary key is a receipt, never its own scored dimension bar.
    expect(screen.queryByText('topology_proximity')).not.toBeInTheDocument();
  });
});

describe('SignalIncidentDetail — block 04 "Your move" (deterministic typed lanes)', () => {
  const planWith = (decisions, generatedBy = 'signal-typed-runbook-compiler-v3') => ({
    responsePlan: { generated_by: generatedBy, decisions },
  });

  it('renders the three operator lanes from the response plan, selected decision winning', () => {
    setHook(
      planWith([
        {
          operator_level: 'L1',
          policy: 'advisory',
          selected: true,
          instruction: 'Inspect bounded metrics for the service.',
        },
        {
          operator_level: 'L2',
          policy: 'advisory',
          selected: true,
          instruction: 'Test competing causes before mitigation.',
        },
        {
          operator_level: 'L3',
          policy: 'approval_required',
          selected: true,
          source: 'selected_failure_mode',
          runbook_id: 'mesh-inventory-rb',
          instruction: 'Approve the catalog runbook.',
        },
      ])
    );
    renderPage();
    expect(screen.getByText('OBSERVE')).toBeInTheDocument();
    expect(screen.getByText('VERIFY')).toBeInTheDocument();
    expect(screen.getByText('ESCALATE')).toBeInTheDocument();
    expect(screen.getByText('Inspect bounded metrics for the service.')).toBeInTheDocument();
    // A runbook-backed L3 is actionable, not locked.
    expect(screen.getByText('Approve the catalog runbook.')).toBeInTheDocument();
  });

  it('locks the escalate lane when there is no versioned failure-mode runbook', () => {
    setHook(
      planWith([
        {
          operator_level: 'L3',
          policy: 'approval_required',
          selected: true,
          source: 'generated_hypothesis',
          instruction: 'Escalate per the service runbook.',
          preconditions: ['no versioned failure modes for this service'],
        },
      ])
    );
    renderPage();
    expect(screen.getByText(/no versioned failure modes for this service/)).toBeInTheDocument();
  });

  it('labels the provenance honestly (the deterministic compiler, never an implied LLM)', () => {
    setHook(
      planWith([
        { operator_level: 'L1', policy: 'advisory', selected: true, instruction: 'Observe.' },
      ])
    );
    renderPage();
    expect(
      screen.getByText(
        /typed by signal-typed-runbook-compiler-v3 · advisory — Signal never executes/
      )
    ).toBeInTheDocument();
  });

  it('hides the typed lanes when no response plan has been compiled', () => {
    // The typed L1/L2/L3 lanes are plan-derived; without a plan they simply do
    // not render (the cockpit decision card still shows below the heading).
    setHook({ responsePlan: null });
    renderPage();
    expect(screen.queryByText('OBSERVE')).not.toBeInTheDocument();
    expect(screen.queryByText('VERIFY')).not.toBeInTheDocument();
  });

  // W1.4 — remediation cites code identity: the lane receipt assembled from
  // the change anchor + the ok code_incident_impact verdict, real fields only.
  const ANCHOR = {
    kind: 'deploy',
    source: 'github',
    ref: 'build #145',
    commit_sha: '029ee79c5abcdef12',
    repo: 'aziron-mesh',
    service: 'checkout-service',
    at: '2026-07-03T09:14:00Z',
  };
  const impactRecord = (result) =>
    atlasRecord({
      query_type: 'code_incident_impact',
      result: JSON.stringify({ results: [result] }),
    });
  const rollbackL3 = {
    operator_level: 'L3',
    policy: 'approval_required',
    selected: true,
    kind: 'rollback',
    source: 'selected_failure_mode',
    runbook_id: 'mesh-inventory-rb',
    instruction: 'Approve the rollback runbook.',
  };

  it('appends the code receipt to the remediation lane: ref, short commit, symbol, owner, untested', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        change_anchor: ANCHOR,
        evidence: [
          impactRecord({
            finding: 'change_intersects',
            commit: '029ee79c5abcdef12',
            repo: 'aziron-mesh',
            changed_symbols: [
              {
                symbol: 'reserveAudit',
                file: 'services/inventory/main.go',
                line: 210,
                owner: '@team-inventory',
              },
            ],
            untested_changed: ['reserveAudit'],
          }),
        ],
      },
      ...planWith([rollbackL3]),
    });
    renderPage();
    expect(
      screen.getByText(
        'rollback build #145 (029ee79c5) — changed reserveAudit (main.go:210, @team-inventory), untested'
      )
    ).toBeInTheDocument();
  });

  it('renders the wrong-rollback caution when the change does not intersect the service path', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        change_anchor: ANCHOR,
        evidence: [
          impactRecord({
            finding: 'change_no_intersection',
            commit: '029ee79c5abcdef12',
            repo: 'aziron-mesh',
          }),
        ],
      },
      ...planWith([rollbackL3]),
    });
    renderPage();
    expect(
      screen.getByText(
        "build #145 (029ee79c5) does not touch this service's path — rollback likely ineffective"
      )
    ).toBeInTheDocument();
  });

  it('renders NO receipt when the anchor has no commit sha (honest absence)', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        change_anchor: { ...ANCHOR, commit_sha: '' },
        evidence: [
          impactRecord({
            finding: 'change_intersects',
            commit: '029ee79c5abcdef12',
            changed_symbols: [
              { symbol: 'reserveAudit', file: 'services/inventory/main.go', line: 210 },
            ],
          }),
        ],
      },
      ...planWith([rollbackL3]),
    });
    renderPage();
    expect(screen.queryByText(/changed reserveAudit \(main\.go:210/)).not.toBeInTheDocument();
    expect(screen.queryByText(/does not touch this service's path/)).not.toBeInTheDocument();
    // The lane itself still renders as before.
    expect(screen.getByText('Approve the rollback runbook.')).toBeInTheDocument();
  });

  it('omits the owner from the receipt when the verdict carries none', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        change_anchor: ANCHOR,
        evidence: [
          impactRecord({
            finding: 'change_intersects',
            commit: '029ee79c5abcdef12',
            changed_symbols: [
              { symbol: 'reserveAudit', file: 'services/inventory/main.go', line: 210, owner: '' },
            ],
            untested_changed: [],
          }),
        ],
      },
      ...planWith([rollbackL3]),
    });
    renderPage();
    expect(
      screen.getByText('rollback build #145 (029ee79c5) — changed reserveAudit (main.go:210)')
    ).toBeInTheDocument();
  });
});

describe('SignalIncidentDetail — workstation claims (views, not fields)', () => {
  it('lists the claiming workstations with deep links, from the server list', async () => {
    setHook({ incident: { ...BASE_INCIDENT, service: 'mesh-checkout' } });
    renderPage();
    // default always claims; uc-a and uc-c scope mesh-checkout; uc-b does not.
    await waitFor(() => expect(screen.getByText(/uc-c · deploy-verification/)).toBeInTheDocument());
    expect(screen.getByText(/uc-a · alert-storm/)).toBeInTheDocument();
    expect(screen.queryByText(/uc-b · streaming-rca/)).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: /uc-c · deploy-verification/ });
    expect(link).toHaveAttribute('href', '/signal/integrations?ws=uc-c');
    expect(
      screen.getByText(/from the workstation API — views, not incident fields/)
    ).toBeInTheDocument();
  });

  it('falls back to the seeded definitions with labeled provenance when the API is down', async () => {
    mocks.workstations.mockRejectedValue(new Error('api down'));
    setHook({ incident: { ...BASE_INCIDENT, service: 'mesh-payment' } });
    renderPage();
    await waitFor(() =>
      expect(
        screen.getByText(/seeded definitions \(API unavailable\) — views, not incident fields/)
      ).toBeInTheDocument()
    );
    // mesh-payment: default + uc-a + uc-b claim; uc-c does not.
    expect(screen.getByRole('link', { name: /uc-b · streaming-rca/ })).toHaveAttribute(
      'href',
      '/signal/integrations?ws=uc-b'
    );
    expect(screen.queryByText(/uc-c · deploy-verification/)).not.toBeInTheDocument();
  });

  it('shows only the default view for a service outside every uc scope', async () => {
    setHook(); // checkout-service — in no uc-* scope
    renderPage();
    await waitFor(() => expect(screen.getByText('Workstations')).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Default workstation/ })).toBeInTheDocument()
    );
    expect(screen.queryByRole('link', { name: /uc-a/ })).not.toBeInTheDocument();
  });
});
