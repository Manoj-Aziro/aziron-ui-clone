import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRunDetail from '../PulseRunDetail';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    testRun: vi.fn(),
    runLens: vi.fn(),
    cancelTestRun: vi.fn(),
    fixFailingTests: vi.fn(),
    raiseCoverage: vi.fn(),
  },
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const RUN_ID = '15a05a8b-16b3-4eea-be81-3b0d8737a91e';

function baseBundle(status) {
  return {
    run: {
      id: RUN_ID,
      status,
      verdict: 'unknown',
      repo_full_name: 'MsysTechnologiesllc/Aziron',
      pr_number: 372,
      pr_title: 'fix: Move the generate image tool',
      created_at: '2026-06-24T04:00:00Z',
      report_summary: {},
    },
    stages: [],
    artifacts: [],
    selection: [],
  };
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/pulse/runs/${RUN_ID}`]}>
      <Routes>
        <Route path="/pulse/runs/:runId" element={<PulseRunDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

// Honest verdict states for runs that executed nothing — regression guards for run 8c996abe, where
// an all-cached completion rendered a plain green PASS with "signed" language over zero execution.
describe('PulseRunDetail verdict honesty', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders an all-cached pass as PASS · ALL CACHED with the attestation reason', async () => {
    const bundle = baseBundle('completed');
    bundle.run.verdict = 'pass';
    bundle.run.report_summary = {
      selected: 0,
      executed: 0,
      passed: 0,
      failed: 0,
      cached: 1,
      report_source: 'all_cached',
      attested: false,
      attestation_mode: 'all_cached_reuse',
    };
    bundle.stages = [
      { id: 'resolve', stage_key: 'resolve_pr', name: 'Resolve PR', status: 'completed' },
      { id: 'sel', stage_key: 'selection', name: 'Select tests', status: 'completed' },
      { id: 'fj', stage_key: 'flake_judge', name: 'Flake judge', status: 'skipped' },
      { id: 'aud', stage_key: 'auditor', name: 'Auditor recall guard', status: 'skipped' },
      { id: 'rep', stage_key: 'report', name: 'Audit report', status: 'completed' },
    ];
    mocks.pulseApi.testRun.mockResolvedValue(bundle);
    mocks.pulseApi.runLens.mockResolvedValue({});

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('PASS · ALL CACHED')).toBeInTheDocument();
    });
    // The attestation card explains WHY the run is not attested.
    expect(screen.getAllByText(/nothing executed — cache reuse/).length).toBeGreaterThan(0);
  });

  it('renders a selection-unsound run as BLOCKED · LOW CONFIDENCE', async () => {
    const bundle = baseBundle('blocked');
    bundle.run.verdict = 'blocked_low_confidence';
    bundle.run.report_summary = {
      selected: 0,
      executed: 0,
      passed: 0,
      failed: 0,
      cached: 1,
      report_source: 'selection_unsound',
      attested: false,
      attestation_mode: 'not_run',
      reason:
        'Nothing was executed: 1 candidate(s) map to frameworks the runner cannot execute. Verdict withheld (low confidence).',
    };
    mocks.pulseApi.testRun.mockResolvedValue(bundle);
    mocks.pulseApi.runLens.mockResolvedValue({});

    renderDetail();

    await waitFor(() => {
      expect(screen.getByText('BLOCKED · LOW CONFIDENCE')).toBeInTheDocument();
    });
  });
});
