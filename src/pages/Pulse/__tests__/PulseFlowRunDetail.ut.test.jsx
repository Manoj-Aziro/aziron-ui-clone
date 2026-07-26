import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseFlowRunDetail from '../PulseFlowRunDetail';

// UT fix-flow surface: stage presentation (two distinct qa-mode stages), skills visibility, the
// UT · PASS outcome chip, and the "UT & Coverage" rail pane fed by the originating test run.
// Heavy sub-surfaces exercised by their own suites are stubbed.
const mocks = vi.hoisted(() => ({
  pulseApi: {
    flow: vi.fn(),
    flowRun: vi.fn(),
    testControlSettings: vi.fn(),
    fleet: vi.fn(),
    testRun: vi.fn(),
    runLens: vi.fn(),
    getChanges: vi.fn(),
    fix: vi.fn(),
    flowRunImpact: vi.fn(),
    gitConnections: vi.fn(),
    cancelFlowRun: vi.fn(),
  },
}));

vi.mock('@/services/pulseApiService', () => ({ pulseApi: mocks.pulseApi }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('streamdown', () => ({
  Streamdown: ({ children }) => <div data-testid="streamdown">{children}</div>,
}));
vi.mock('@/components/pulse/PulseWorkspaceDrawer', () => ({
  default: () => null,
}));
vi.mock('@/components/pulse/StageEventsLoader', () => ({
  default: () => null,
}));
vi.mock('@/components/pulse/PulsePipelineStepper', () => ({
  default: () => <div data-testid="pipeline-stepper" />,
}));

const UT_MEMORY = [
  '## Coder',
  '- Patched src/lib/date.js off-by-one.',
  '',
  '## QA Automation - Coverage Triage',
  '- 3 failing suites triaged; 2 change-induced.',
  '',
  '## QA - Coverage Verification (PASS/FAIL)',
  'Verdict: PASS',
  '- diff coverage 82.4% >= floor 70%.',
].join('\n');

const FLOW_DEF = {
  id: 'ut-fix-def',
  name: 'UT fix (multi-mode)',
  graph: {
    nodes: [
      { id: 'qa_automation', mode: 'qa', label: 'QA Automation - Coverage Triage' },
      { id: 'coder', mode: 'coder' },
      { id: 'coverage_verify', mode: 'qa', label: 'QA - Coverage Verification' },
      { id: 'reviewer', mode: 'reviewer' },
    ],
    edges: [
      { from: 'qa_automation', to: 'coder', condition: 'always' },
      { from: 'coder', to: 'coverage_verify', condition: 'always' },
      { from: 'coverage_verify', to: 'coder', condition: 'qa_fail' },
      { from: 'coverage_verify', to: 'reviewer', condition: 'always' },
    ],
  },
};

const FLOW_RUN = {
  run: {
    id: 'fr-1',
    status: 'completed',
    title: 'Fix failing unit tests',
    branch_name: 'ai/ut-fix-1',
    pr_url: 'https://github.com/acme/api/pull/10',
    cycle_count: 0,
    test_run_id: 'tr-77',
    skills_applied: [
      {
        node_id: 'qa_automation',
        role: 'qa',
        slug: 'ut-triage',
        name: 'UT Triage',
        path: '.agents/skills/ut-triage/SKILL.md',
      },
    ],
  },
  stages: [
    { id: 'st-1', node_id: 'qa_automation', mode: 'qa', status: 'completed' },
    { id: 'st-2', node_id: 'coder', mode: 'coder', status: 'completed' },
    { id: 'st-3', node_id: 'coverage_verify', mode: 'qa', status: 'completed' },
    { id: 'st-4', node_id: 'reviewer', mode: 'reviewer', status: 'completed' },
  ],
  repos: [
    {
      repo_full_name: 'acme/api',
      role: 'primary',
      pr_url: 'https://github.com/acme/api/pull/10',
      files_changed: 1,
    },
    {
      repo_full_name: 'acme/web',
      role: 'dependency',
      pr_url: 'https://github.com/acme/web/pull/11',
      files_changed: 2,
    },
  ],
  memory: UT_MEMORY,
};

const TEST_RUN_BUNDLE = {
  run: {
    id: 'tr-77',
    status: 'completed',
    verdict: 'fail_real',
    report_summary: {
      failed: 3,
      passed: 41,
      executed: 44,
      diff_coverage: 52.4,
      coverage_floor: 70,
    },
  },
  stages: [],
  artifacts: [],
  selection: [],
};

const COVERAGE_LENS = {
  diff_coverage: 52.4,
  areas: [
    { area: 'src/lib/date.js', lines_pct: 41.2, changed: true },
    { area: 'src/lib/other.js', lines_pct: 88, changed: false },
  ],
};

function renderPage() {
  mocks.pulseApi.flow.mockResolvedValue(FLOW_DEF);
  mocks.pulseApi.flowRun.mockResolvedValue(FLOW_RUN);
  mocks.pulseApi.testControlSettings.mockResolvedValue({ settings: {} });
  mocks.pulseApi.fleet.mockResolvedValue(null);
  mocks.pulseApi.testRun.mockResolvedValue(TEST_RUN_BUNDLE);
  mocks.pulseApi.runLens.mockResolvedValue(COVERAGE_LENS);
  return render(
    <MemoryRouter initialEntries={['/pulse/flows/ut-fix-def/runs/fr-1']}>
      <Routes>
        <Route path="/pulse/flows/:flowId/runs/:runId" element={<PulseFlowRunDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PulseFlowRunDetail — UT fix flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the two qa-mode UT stages with distinct first-class labels', async () => {
    renderPage();
    const triage = await screen.findByTestId('flow-stage-head-qa_automation');
    expect(within(triage).getByText('QA Automation')).toBeInTheDocument();
    expect(within(triage).getByText('coverage triage · read tests')).toBeInTheDocument();
    const verify = screen.getByTestId('flow-stage-head-coverage_verify');
    expect(within(verify).getByText('Coverage Verify')).toBeInTheDocument();
    expect(within(verify).getByText('independent rerun · PASS/FAIL')).toBeInTheDocument();
  });

  it('shows the UT · PASS outcome chip from the coverage_verify memory section (QA chip suppressed)', async () => {
    renderPage();
    expect(await screen.findByText('UT · PASS')).toBeInTheDocument();
    expect(screen.queryByText('QA · PASS')).not.toBeInTheDocument();
  });

  it('shows the per-stage skill chip and the Repo skills rail row from run.skills_applied', async () => {
    renderPage();
    const chip = await screen.findByTestId('flow-stage-skill-qa_automation');
    expect(chip).toHaveTextContent('Skill: ut-triage');
    expect(chip).toHaveAttribute('title', 'UT Triage\n.agents/skills/ut-triage/SKILL.md');
    const rail = screen.getByTestId('flow-repo-skills');
    expect(within(rail).getByText('ut-triage')).toBeInTheDocument();
  });

  it('renders per-repo PR links for multi-repo flow completion', async () => {
    renderPage();
    expect(await screen.findByText('Repository PRs')).toBeInTheDocument();
    const dependency = screen.getByRole('link', { name: /acme\/web dependency PR 11 2 files/i });
    expect(dependency).toHaveAttribute('href', 'https://github.com/acme/web/pull/11');
    expect(screen.getByRole('link', { name: /acme\/api primary PR 10 1 file/i })).toHaveAttribute(
      'href',
      'https://github.com/acme/api/pull/10'
    );
  });

  it('renders the UT & Coverage pane (verdict, counts, diff vs floor, files, link) in Risk & Tests', async () => {
    renderPage();
    await screen.findByTestId('flow-stage-head-qa_automation');
    fireEvent.click(screen.getByText('Risk & Tests'));

    const pane = await screen.findByTestId('flow-ut-coverage');
    await waitFor(() => {
      expect(within(pane).getByTestId('flow-ut-verdict')).toHaveTextContent('fail real');
    });
    expect(mocks.pulseApi.testRun).toHaveBeenCalledWith('tr-77');
    expect(mocks.pulseApi.runLens).toHaveBeenCalledWith('tr-77', 'coverage');
    expect(within(pane).getByText('failed').previousSibling).toBeTruthy();
    expect(within(pane).getByText('3')).toBeInTheDocument();
    expect(within(pane).getByText('41')).toBeInTheDocument();
    expect(within(pane).getByTestId('flow-ut-diff-coverage')).toHaveTextContent(
      'diff coverage 52.4% vs floor 70%'
    );
    expect(within(pane).getByTestId('flow-ut-diff-coverage')).toHaveTextContent('below floor');
    expect(within(pane).getByText('src/lib/date.js')).toBeInTheDocument();
    expect(within(pane).getByTestId('flow-ut-run-link')).toHaveAttribute(
      'href',
      '/pulse/runs/tr-77'
    );
  });

  it('stays silent when the run has no skills and no test_run_id (classic fix flow)', async () => {
    mocks.pulseApi.flowRun.mockResolvedValue({
      ...FLOW_RUN,
      run: { ...FLOW_RUN.run, test_run_id: null, skills_applied: null },
    });
    mocks.pulseApi.flow.mockResolvedValue(FLOW_DEF);
    mocks.pulseApi.testControlSettings.mockResolvedValue({ settings: {} });
    mocks.pulseApi.fleet.mockResolvedValue(null);
    render(
      <MemoryRouter initialEntries={['/pulse/flows/ut-fix-def/runs/fr-1']}>
        <Routes>
          <Route path="/pulse/flows/:flowId/runs/:runId" element={<PulseFlowRunDetail />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByTestId('flow-stage-head-qa_automation');
    expect(screen.queryByTestId('flow-repo-skills')).not.toBeInTheDocument();
    expect(screen.queryByTestId('flow-stage-skill-qa_automation')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Risk & Tests'));
    expect(screen.queryByTestId('flow-ut-coverage')).not.toBeInTheDocument();
    expect(mocks.pulseApi.testRun).not.toHaveBeenCalled();
  });
});
