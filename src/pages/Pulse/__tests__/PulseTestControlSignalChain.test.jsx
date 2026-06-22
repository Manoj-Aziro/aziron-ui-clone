import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseTestControlPage from '@/pages/Pulse/PulseTestControlPage';

const mocks = vi.hoisted(() => ({ runLens: vi.fn(), testControlLens: vi.fn() }));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    runLens: (...a) => mocks.runLens(...a),
    testControlLens: (...a) => mocks.testControlLens(...a),
  },
}));

const RUN = '47b3554a-56fa-4387-a0f1-01ff3af5ad25';

// A realistic run-scoped signalchain payload shaped exactly like lensSignalChain returns: real per-tier
// token/cost/steps + a rolled flow total under `usage`.
const PAYLOAD = {
  run_id: RUN,
  pr_number: 80,
  selected: 1,
  candidates: 3,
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

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/pulse/signalchain?run=${RUN}`]}>
      <Routes>
        <Route path="/pulse/signalchain" element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderSelectionPage() {
  return render(
    <MemoryRouter initialEntries={[`/pulse/selection?run=${RUN}`]}>
      <Routes>
        <Route path="/pulse/selection" element={<PulseTestControlPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SignalChain lens — spine + backed token/cost', () => {
  beforeEach(() => {
    mocks.runLens.mockReset();
    mocks.testControlLens.mockReset();
    mocks.runLens.mockResolvedValue(PAYLOAD);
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
    expect(screen.getByText(/Collapse all|Expand all/)).toBeInTheDocument();
  });

  it('renders the shared signal memory document', async () => {
    renderPage();
    await screen.findAllByText('Impact Analyst');
    expect(screen.getByText(/11 symbols · 1 contract delta/)).toBeInTheDocument();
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
    expect(screen.queryByText(/all passed/i)).not.toBeInTheDocument();
  });
});
