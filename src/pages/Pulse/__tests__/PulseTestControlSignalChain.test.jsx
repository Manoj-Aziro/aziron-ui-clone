import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTestControlPage from '@/pages/Pulse/PulseTestControlPage';
import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

const mocks = vi.hoisted(() => ({
  runLens: vi.fn(),
  testRun: vi.fn(),
  testControlLens: vi.fn(),
  pulseTestRunEventsUrl: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    runLens: (...a) => mocks.runLens(...a),
    testRun: (...a) => mocks.testRun(...a),
    testControlLens: (...a) => mocks.testControlLens(...a),
  },
  pulseTestRunEventsUrl: (...a) => mocks.pulseTestRunEventsUrl(...a),
}));

const RUN = '47b3554a-56fa-4387-a0f1-01ff3af5ad25';

// A realistic run-scoped signalchain payload shaped exactly like lensSignalChain returns: real per-tier
// token/cost/steps + a rolled flow total under `usage`.
const PAYLOAD = {
  run_id: RUN,
  pr_number: 80,
  repo_full_name: 'MsysTechnologiesllc/aziron-ui',
  pr_title: 'refactor(appconnect): token-cache',
  trigger_source: 'manual',
  source_type: 'pr',
  selection_mode: 'pulse_selected',
  risk_budget: 'balanced',
  head_sha: 'a41f0c2abcd1234',
  short_head_sha: 'a41f0c2',
  selected: 1,
  candidates: 3,
  cached: 1,
  skipped: 1,
  executed: 1,
  passed: 1,
  failed: 0,
  flake: 1,
  verdict: 'pass',
  status: 'completed',
  attested: true,
  signal_memory: '## Impact Analyst (claude-haiku-4-5)\n11 symbols · 1 contract delta\n',
  loopbacks: [
    {
      from: 'flake',
      to: 'selection',
      kind: 'quarantine',
      count: 1,
      detail: '1 test quarantined as flake',
    },
  ],
  loopback_capabilities: [
    {
      from: 'flake',
      to: 'selection',
      kind: 'retry_or_quarantine',
      title: 'Flake Judge → Selector/Runner',
      detail: 'available when a failing suite needs retry or quarantine reconciliation',
      available: true,
      fired: true,
      count: 1,
    },
    {
      from: 'auditor',
      to: 'risk',
      kind: 'audit_disagreement',
      title: 'Auditor → Risk Oracle',
      detail: 'available when audit disagrees with the risk cut-line',
      available: true,
      fired: false,
      count: 0,
    },
  ],
  tiers: [
    {
      key: 'impact',
      stage: 'Impact Analyst',
      role: 'changed files → symbols',
      model: 'claude-haiku-4-5',
      status: 'completed',
      evidence: 'Impacted 11 symbols.',
      summary: '11 symbols',
      stage_key: 'change_graph',
      metadata: { impacted_symbols: ['TokenCache.Get'], contract_deltas: ['Provider.Token'] },
      duration_ms: 5100,
      lens: 'coverage',
      tokens_in: 14200,
      tokens_out: 3100,
      requests: 1,
      steps: 1,
      cost_usd: 0.02,
    },
    {
      key: 'risk',
      stage: 'Risk Oracle',
      role: 'P(fail) per candidate',
      model: 'gpt-5.4',
      status: 'completed',
      evidence: 'Ranked candidates.',
      summary: '3 candidates scored',
      stage_key: 'risk_oracle',
      metadata: { risk_budget: 'balanced' },
      duration_ms: 4800,
      lens: 'risk-model',
      tokens_in: 48600,
      tokens_out: 9400,
      requests: 1,
      steps: 1,
      cost_usd: 0.09,
    },
    {
      key: 'selector',
      stage: 'Selector / Runner',
      role: 'cut-line + cache + scope',
      model: '',
      status: 'completed',
      evidence: 'Ran selected suites.',
      summary: '1 ran',
      stage_key: 'selection',
      metadata: { selected: 1, cached: 1 },
      duration_ms: 275000,
      lens: 'selection',
      deterministic: true,
      steps: 1,
    },
    {
      key: 'flake',
      stage: 'Flake Judge',
      role: 'rerun + classify',
      model: 'claude-sonnet-4-6',
      status: 'completed',
      evidence: 'Classified flake.',
      summary: '1 flake',
      stage_key: 'flake_judge',
      metadata: { quarantined: 1 },
      duration_ms: 6300,
      lens: 'flake',
      tokens_in: 31400,
      tokens_out: 7800,
      requests: 1,
      steps: 1,
      cost_usd: 0.06,
    },
    {
      key: 'auditor',
      stage: 'Auditor',
      role: 'coverage + report signature',
      model: 'gpt-5.4',
      status: 'completed',
      evidence: 'Signed off.',
      summary: '0 escapes',
      stage_key: 'report',
      metadata: { attested: true },
      duration_ms: 3900,
      lens: 'shadow-replay',
      tokens_in: 14800,
      tokens_out: 4000,
      requests: 1,
      steps: 1,
      cost_usd: 0.03,
    },
  ],
  usage: {
    input_tokens: 109000,
    output_tokens: 24300,
    total_tokens: 133300,
    requests: 4,
    cost_usd: 0.2,
    priced: true,
  },
};

const SELECTION_PAYLOAD = {
  run_id: RUN,
  pr_number: 686,
  repo_full_name: 'MsysTechnologiesllc/aziron-ui',
  selected: 2,
  total_unit: 5,
  changed_files: 2,
  cached: 2,
  executed: 0,
  passed: 0,
  failed: 0,
  total_duration_ms: 0,
  risk_budget: 'safe',
  cut_value: 0.4,
  cut_value_source: 'risk_oracle',
  changed: [
    { file: 'src/pages/invoice/Projects.jsx', status: 'modified' },
    { file: 'src/pages/invoice/shared/projectCode.js', status: 'added' },
  ],
  suites: [
    {
      suite: 'invoice/__tests__/InvoiceCreate.test.jsx',
      file_path: 'src/pages/invoice/__tests__/InvoiceCreate.test.jsx',
      reason: 'Invoice project creation changed.',
      p_fail: 0.72,
      state: 'run',
      result: '',
      tests_run: 0,
      passed: 0,
      failed: 0,
      duration_ms: 0,
      from_cache: false,
    },
    {
      suite: 'invoice/__tests__/Projects.test.jsx',
      file_path: 'src/pages/invoice/__tests__/Projects.test.jsx',
      reason: 'Project list behavior changed.',
      p_fail: 0.71,
      state: 'widen',
      result: '',
      tests_run: 0,
      passed: 0,
      failed: 0,
      duration_ms: 0,
      from_cache: false,
    },
    {
      suite: 'invoice/__tests__/InvoiceList.test.jsx',
      file_path: 'src/pages/invoice/__tests__/InvoiceList.test.jsx',
      reason: 'No new impact since last successful run.',
      p_fail: 0.1,
      state: 'cache',
      result: 'pass',
      tests_run: 8,
      passed: 8,
      failed: 0,
      duration_ms: 430,
      from_cache: true,
    },
    {
      suite: 'invoice/__tests__/LegacyInvoice.test.jsx',
      file_path: 'src/pages/invoice/__tests__/LegacyInvoice.test.jsx',
      reason: 'Outside this PR impact.',
      p_fail: 0.05,
      state: 'skip',
      result: '',
      tests_run: 0,
      passed: 0,
      failed: 0,
      duration_ms: 0,
      from_cache: false,
    },
  ],
};

const CHANGE_GRAPH_PAYLOAD = {
  run_id: RUN,
  pr_number: 686,
  changed_files: 2,
  changed_symbols: 3,
  exported: 2,
  cross_repo_edges: 0,
  candidate_suites: 2,
  index_status: 'ready',
  files: [
    { path: 'cmd/server/main_with_db.go', status: 'modified', changes: 18 },
    { path: 'internal/agent/manager.go', status: 'modified', changes: 9 },
  ],
  edges: [
    { edge: 'cmd/server/main_with_db.go → internal/agent.Manager', detail: 'dependency' },
    { edge: 'internal/agent/manager.go → context', detail: 'call' },
  ],
  served_routes: [],
  cross_repo_impacts: [],
  unlinked_dependencies: [],
  impacted_services: [],
};

const RISK_COLD_PAYLOAD = {
  run_id: RUN,
  repo: 'MsysTechnologiesllc/aziron-ui',
  candidates_scored: 3,
  risk_budget: 'balanced',
  empty_model: true,
  note: 'Risk model trains after enough labeled runs; live scoring uses the Risk Oracle per run.',
  scored: [
    {
      suite: 'invoice/__tests__/InvoiceCreate.test.jsx',
      p_fail: 0.72,
      state: 'run',
      reason: 'Invoice project creation changed.',
    },
    {
      suite: 'invoice/__tests__/Projects.test.jsx',
      p_fail: 0.41,
      state: 'widen',
      reason: 'Project list behavior changed.',
    },
    {
      suite: 'invoice/__tests__/InvoiceList.test.jsx',
      p_fail: 0.08,
      state: 'cache',
      reason: 'No new impact since last successful run.',
    },
  ],
};

const RISK_TRAINED_PAYLOAD = {
  run_id: RUN,
  repo: 'MsysTechnologiesllc/aziron-ui',
  candidates_scored: 880,
  risk_budget: 'safe',
  cut_value: 0.07,
  model_version: '2.4.8',
  model_trained_at: '2026-06-14T03:14:00Z',
  metrics: {
    auc: 0.974,
    recall: 0.999,
    psi_drift: 0.07,
    labels_count: 4182,
    builds_count: 96,
    brier: 0.041,
    ece: 0.018,
  },
  features: [
    { feature: 'Symbol proximity', contribution: 0.28, detail: '1 import hop' },
    { feature: 'Code-impact risk (Pulse)', contribution: 0.16, detail: 'high risk' },
  ],
  calibration: {
    buckets: [
      { range: '0.00-0.20', predicted_pct: 0.12, actual_pct: 0.1 },
      { range: '0.80-1.00', predicted_pct: 0.88, actual_pct: 0.91 },
    ],
  },
  scored: [
    {
      suite: 'src/pages/interview/__tests__/InterviewSettings.test.jsx',
      p_fail: 0.94,
      state: 'run',
      reason: '1 import hop from changed detail helper.',
    },
    {
      suite: 'src/pages/insurance/__tests__/Configuration.test.jsx',
      p_fail: 0.71,
      state: 'widen',
      reason: 'Same module changed.',
    },
  ],
  label_sources: [
    {
      source: 'CI build outcomes',
      signal: 'pass/fail per suite per SHA',
      labels: 3041,
      last: '12m ago',
    },
  ],
  area_accuracy: [
    { area: 'src/pages/interview', recall: 1, precision: 0.91, brier: 0.038, drift: 'watch' },
  ],
  feature_drift: [{ feature: 'Symbol proximity', psi: 0.06 }],
  retrain_history: [
    {
      version: '2.4.8',
      when: '2026-06-14T03:14:00Z',
      note: '+code-impact risk feature',
      current: true,
    },
  ],
};

const RISK_ESTATE_PAYLOAD = {
  lens: 'risk-model',
  estate: true,
  repos: 2,
  models: [
    { repo: 'MsysTechnologiesllc/aziron-ui', status: 'calibrated', version: 8 },
    { repo: 'MsysTechnologiesllc/Aziron', status: 'cold', version: 0 },
  ],
};

function renderPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[`/pulse/signalchain?run=${RUN}`]}>
      <Routes>
        <Route path="/pulse/signalchain" element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderSelectionPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[`/pulse/selection?run=${RUN}`]}>
      <Routes>
        <Route path="/pulse/selection" element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderChangeGraphPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[`/pulse/change-graph?run=${RUN}`]}>
      <Routes>
        <Route path="/pulse/change-graph" element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderRiskPage(initialEntry = `/pulse/risk-model?run=${RUN}`) {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/pulse/risk-model" element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderLensPage(path) {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[`${path}?run=${RUN}`]}>
      <Routes>
        <Route path={path} element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Run-scoped lens navigation', () => {
  beforeEach(() => {
    mocks.runLens.mockReset().mockResolvedValue({
      pr_number: 80,
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      selected: 0,
    });
    mocks.testControlLens.mockReset();
    mocks.testRun.mockReset().mockResolvedValue({ run: {} });
    mocks.pulseTestRunEventsUrl.mockReset().mockResolvedValue('http://pulse.test/events');
  });

  it.each(['/pulse/selection', '/pulse/coverage', '/pulse/flake', '/pulse/risk-model'])(
    'shows a backlink to the selected run on %s',
    async (path) => {
      renderLensPage(path);

      expect(screen.getByRole('link', { name: `Run ${RUN.slice(0, 8)}` })).toHaveAttribute(
        'href',
        `/pulse/runs/${RUN}`
      );
      const prLinks = await screen.findAllByRole('link', { name: 'PR 80' });
      expect(prLinks.length).toBeGreaterThanOrEqual(1);
      prLinks.forEach((link) => {
        expect(link).toHaveAttribute(
          'href',
          'https://github.com/MsysTechnologiesllc/aziron-ui/pull/80'
        );
      });
    }
  );

  it('uses the shadow API lens for the shadow-replay header subtitle', async () => {
    renderLensPage('/pulse/shadow-replay');

    await screen.findByRole('link', { name: 'PR 80' });

    expect(
      mocks.runLens.mock.calls.some(([runId, lens]) => runId === RUN && lens === 'shadow')
    ).toBe(true);
    expect(mocks.runLens).not.toHaveBeenCalledWith(RUN, 'shadow-replay');
  });

  it('does not force optional run-detail metadata on the change-graph route', async () => {
    mocks.runLens.mockImplementation((_run, lens) =>
      Promise.resolve(lens === 'selection' ? SELECTION_PAYLOAD : CHANGE_GRAPH_PAYLOAD)
    );

    renderChangeGraphPage();

    expect(await screen.findByText('Blast radius')).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.runLens.mock.calls.some(([, lens]) => lens === 'selection')).toBe(true)
    );
    expect(mocks.testRun).not.toHaveBeenCalled();
    expect(mocks.runLens.mock.calls).toContainEqual([
      RUN,
      'selection',
      { skipUnauthorizedLogout: true },
    ]);
  });
});

describe('SignalChain lens — spine + backed token/cost', () => {
  beforeEach(() => {
    mocks.runLens.mockReset();
    mocks.testControlLens.mockReset();
    mocks.pulseTestRunEventsUrl.mockReset().mockResolvedValue('http://pulse.test/events');
    Element.prototype.scrollIntoView = vi.fn();
    mocks.runLens.mockResolvedValue(PAYLOAD);
  });

  it('renders the prototype header, meta strip, this-run card, and run actions from backed data', async () => {
    renderPage();

    expect(await screen.findByText('This run · SignalChain')).toBeInTheDocument();
    expect(screen.getAllByText('Trigger').length).toBeGreaterThan(0);
    expect(screen.getByText('Selected / ran')).toBeInTheDocument();
    expect(screen.getByText('manual')).toBeInTheDocument();
    expect(screen.getAllByText(/refactor\(appconnect\): token-cache/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Open run/i })).toHaveAttribute(
      'href',
      `/pulse/runs/${RUN}`
    );
    expect(screen.getByRole('link', { name: 'PR 80' })).toHaveAttribute(
      'href',
      'https://github.com/MsysTechnologiesllc/aziron-ui/pull/80'
    );
    expect(screen.getAllByRole('link', { name: 'PR #80' }).length).toBeGreaterThan(0);
    screen.getAllByRole('link', { name: 'PR #80' }).forEach((link) => {
      expect(link).toHaveAttribute(
        'href',
        'https://github.com/MsysTechnologiesllc/aziron-ui/pull/80'
      );
    });
    expect(screen.getByRole('button', { name: /Flow memory/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Replay$/i })).toBeInTheDocument();
  });

  it('renders every tier (spine + mini-map) with its real per-run model, not a fabricated n/a', async () => {
    renderPage();
    // Each tier name renders at least twice — once on the spine, once in the mini-map navigator.
    expect((await screen.findAllByText('Impact Analyst')).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Risk Oracle').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Selector / Runner').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Flake Judge').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Auditor').length).toBeGreaterThanOrEqual(2);
    // real per-run model badge (execution evidence), not a fabricated 'n/a'
    expect(screen.getAllByText('claude-haiku-4-5').length).toBeGreaterThan(0);
    expect(screen.queryByText('n/a')).not.toBeInTheDocument();
  });

  it('surfaces the backed flow spend KPI and the Tokens & cost rail total', async () => {
    renderPage();
    await screen.findAllByText('Impact Analyst');
    // Flow spend KPI (priced) + rail total both render the rolled cost.
    expect(screen.getAllByText('$0.20').length).toBeGreaterThan(0);
    // Token meter renders the real input/output totals.
    expect(screen.getByText('109,000')).toBeInTheDocument();
    expect(screen.getByText('24,300')).toBeInTheDocument();
  });

  it('shows per-tier priced spend in the rail breakdown', async () => {
    renderPage();
    await screen.findAllByText('Impact Analyst');
    // Per-tier cost rows in the Tokens & cost card.
    expect(screen.getAllByText('$0.02').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$0.09').length).toBeGreaterThan(0);
  });

  it('renders a real loopback edge and the expand-all control', async () => {
    renderPage();
    await screen.findAllByText('Impact Analyst');
    expect(screen.getByText(/test quarantined as flake/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Auditor → Risk Oracle/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not taken/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Collapse all|Expand all/)).toBeInTheDocument();
  });

  it('renders the shared signal memory document', async () => {
    renderPage();
    await screen.findAllByText('Impact Analyst');
    expect(screen.getByText(/11 symbols · 1 contract delta/)).toBeInTheDocument();
  });

  it('supports Flow memory jump and replaying the expanded spine', async () => {
    renderPage();
    await screen.findAllByText('Impact Analyst');

    fireEvent.click(screen.getByRole('button', { name: /Flow memory/i }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Collapse all/i }));
    expect(screen.queryByText('Impacted 11 symbols.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Replay$/i }));
    expect(await screen.findByText('Impacted 11 symbols.')).toBeInTheDocument();
  });

  it('refreshes the backed lens when a SignalChain SSE event arrives', async () => {
    class FakeEventSource {
      static instances = [];

      constructor(url) {
        this.url = url;
        this.listeners = {};
        FakeEventSource.instances.push(this);
      }

      addEventListener(type, handler) {
        this.listeners[type] = [...(this.listeners[type] || []), handler];
      }

      removeEventListener(type, handler) {
        this.listeners[type] = (this.listeners[type] || []).filter((h) => h !== handler);
      }

      close() {}

      emit(type, data) {
        (this.listeners[type] || []).forEach((handler) =>
          handler({ type, data: JSON.stringify(data) })
        );
      }
    }
    const original = window.EventSource;
    window.EventSource = FakeEventSource;
    try {
      renderPage();
      await screen.findAllByText('Impact Analyst');
      await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
      FakeEventSource.instances[0].emit('signal_stage', {
        kind: 'signal_stage',
        stage: 'risk',
        status: 'running',
      });
      await waitFor(() => expect(mocks.runLens.mock.calls.length).toBeGreaterThan(2));
      expect(mocks.pulseTestRunEventsUrl).toHaveBeenCalledWith(RUN, { history: false });
    } finally {
      window.EventSource = original;
    }
  });

  it('does not crash on a legacy run with no usage block', async () => {
    mocks.runLens.mockResolvedValue({
      ...PAYLOAD,
      usage: {
        input_tokens: 0,
        output_tokens: 0,
        total_tokens: 0,
        requests: 0,
        cost_usd: 0,
        priced: false,
      },
      tiers: PAYLOAD.tiers.map((t) => ({
        ...t,
        tokens_in: undefined,
        tokens_out: undefined,
        cost_usd: undefined,
        requests: undefined,
      })),
    });
    renderPage();
    await screen.findAllByText('Impact Analyst');
    // Honest empty-state copy instead of a fabricated bar.
    expect(screen.getByText(/Per-tier token accounting isn/i)).toBeInTheDocument();
  });
});

describe('Selection lens — QA-friendly summary', () => {
  beforeEach(() => {
    mocks.runLens.mockReset();
    mocks.testRun.mockReset().mockResolvedValue({ run: {} });
    mocks.testControlLens.mockReset();
    mocks.runLens.mockResolvedValue(SELECTION_PAYLOAD);
  });

  it('shows a not-run state for selected tests that have no execution result yet', async () => {
    renderSelectionPage();
    expect(await screen.findByText('QA summary')).toBeInTheDocument();
    expect(screen.getByText('Ready for QA run')).toBeInTheDocument();
    expect(screen.getByText('Not run')).toBeInTheDocument();
    expect(screen.getByText('Needs QA run')).toBeInTheDocument();
    expect(screen.getByText('Why these tests were picked')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'PR 686' }).length).toBeGreaterThanOrEqual(2);
    screen.getAllByRole('link', { name: 'PR 686' }).forEach((link) => {
      expect(link).toHaveAttribute(
        'href',
        'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686'
      );
    });
    expect(screen.queryByText(/all passed/i)).not.toBeInTheDocument();
  });

  it('links the PR id from run detail metadata when the selection lens omits repo fields', async () => {
    const lensWithoutRepo = { ...SELECTION_PAYLOAD };
    delete lensWithoutRepo.repo_full_name;
    mocks.runLens.mockResolvedValue(lensWithoutRepo);
    mocks.testRun.mockResolvedValue({
      run: {
        pr_number: 686,
        pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686',
      },
    });

    renderSelectionPage();

    await screen.findByText('QA summary');
    expect(mocks.testRun).toHaveBeenCalledWith(RUN, { skipUnauthorizedLogout: true });
    screen.getAllByRole('link', { name: 'PR 686' }).forEach((link) => {
      expect(link).toHaveAttribute(
        'href',
        'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686'
      );
    });
  });
});

describe('Risk model lens', () => {
  beforeEach(() => {
    mocks.runLens.mockReset();
    mocks.testControlLens.mockReset();
  });

  it('renders cold-start per-run scoring without fabricated trained-model sections', async () => {
    mocks.runLens.mockResolvedValue(RISK_COLD_PAYLOAD);

    renderRiskPage();

    expect(await screen.findByText('Risk model — cold start')).toBeInTheDocument();
    expect(mocks.runLens.mock.calls.some(([runId, lens]) => runId === RUN && lens === 'risk')).toBe(
      true
    );
    expect(mocks.testControlLens).not.toHaveBeenCalled();
    expect(screen.getByText('invoice/__tests__/InvoiceCreate.test.jsx')).toBeInTheDocument();
    expect(screen.getAllByText('0.720').length).toBeGreaterThan(0);
    expect(screen.queryByText('AUC')).not.toBeInTheDocument();
    expect(screen.queryByText('Feature contribution')).not.toBeInTheDocument();
    expect(screen.queryByText('Calibration')).not.toBeInTheDocument();
  });

  it('renders trained-model metrics, feature importance, and calibration from the API payload', async () => {
    mocks.runLens.mockResolvedValue(RISK_TRAINED_PAYLOAD);

    renderRiskPage();

    expect(await screen.findByText('This run · Risk Oracle scoring')).toBeInTheDocument();
    expect(screen.getByText('0.974')).toBeInTheDocument();
    expect(screen.getAllByText('Symbol proximity').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Code-impact risk (Pulse)').length).toBeGreaterThan(0);
    expect(screen.getByText(/12.0% predicted \/ 10.0% actual/)).toBeInTheDocument();
    expect(screen.getByText('Training-label sources')).toBeInTheDocument();
    expect(screen.getByText('Per-area accuracy')).toBeInTheDocument();
    expect(screen.getByText('Retrain history')).toBeInTheDocument();
  });

  it('fetches the estate risk-model rollup when no run is selected', async () => {
    mocks.testControlLens.mockResolvedValue(RISK_ESTATE_PAYLOAD);

    renderRiskPage('/pulse/risk-model');

    expect(await screen.findByText('Risk models — estate')).toBeInTheDocument();
    expect(mocks.testControlLens).toHaveBeenCalledWith('risk-model');
    expect(mocks.runLens).not.toHaveBeenCalled();
    expect(screen.getByText('MsysTechnologiesllc/aziron-ui')).toBeInTheDocument();
  });
});
