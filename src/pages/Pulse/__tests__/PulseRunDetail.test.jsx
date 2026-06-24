import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRunDetail from '@/pages/Pulse/PulseRunDetail';

const mocks = vi.hoisted(() => ({
  testRun: vi.fn(),
  runLens: vi.fn(),
  cancelTestRun: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    testRun: (...args) => mocks.testRun(...args),
    runLens: (...args) => mocks.runLens(...args),
    cancelTestRun: (...args) => mocks.cancelTestRun(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const RUN_ID = 'be19e1c8-e1cd-4cad-927b-6022f8154789';

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/pulse/runs/${RUN_ID}`]}>
      <Routes>
        <Route path="/pulse/runs/:runId" element={<PulseRunDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PulseRunDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.testRun.mockResolvedValue({
      run: {
        id: RUN_ID,
        status: 'completed',
        verdict: 'unknown',
        repo_full_name: 'MsysTechnologiesllc/Aziron',
        pr_number: 372,
        pr_url: 'https://github.com/MsysTechnologiesllc/Aziron/pull/372',
        pr_title: 'fix: Move the generate image tool to proper mcp tools and discovery.',
        base_sha: 'dba00598',
        head_sha: '81f557e1',
        selection_mode: 'pulse_selected',
        change_graph: {
          index_status: 'ready',
          max_depth: 1,
          changed_files: 0,
          changed_symbols: 0,
          candidate_suites: 0,
        },
        report_summary: {
          verdict: 'unknown',
          selected: 0,
          cached: 0,
          skipped: 0,
          executed: 0,
          passed: 0,
          failed: 0,
          total_candidates: 0,
        },
        created_at: '2026-06-24T04:30:00Z',
      },
      stages: [],
      artifacts: [],
      selection: [],
    });
    mocks.runLens.mockImplementation((_runId, lens) => {
      if (lens === 'selection') {
        return Promise.resolve({
          selected: 0,
          cached: 0,
          skipped: 0,
          executed: 0,
          passed: 0,
          failed: 0,
          total_unit: 0,
        });
      }
      if (lens === 'change-graph') {
        return Promise.resolve({
          index_status: 'ready',
          max_depth: 1,
          changed_files: 0,
          changed_symbols: 0,
          candidate_suites: 0,
          files: [],
          edges: [],
        });
      }
      if (lens === 'signalchain') {
        return Promise.resolve({ verdict: 'unknown', attested: false, tiers: [], loopbacks: [] });
      }
      return Promise.resolve({ empty: true });
    });
  });

  it('renders a terminal zero-failure unknown run as pass instead of unknown', async () => {
    renderDetail();

    expect(await screen.findByText('PASS')).toBeInTheDocument();
    expect(screen.getAllByText('pass').length).toBeGreaterThan(0);
    expect(screen.queryByText('UNKNOWN')).not.toBeInTheDocument();
    expect(screen.getByText(/executing/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(mocks.runLens).toHaveBeenCalledWith(RUN_ID, 'selection');
    });
  });
});
