import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRunDetail from '../PulseRunDetail';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    testRun: vi.fn(),
    runLens: vi.fn(),
    cancelTestRun: vi.fn(),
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

function bundleFor(status, stageStatus = status === 'running' ? 'running' : 'completed') {
  return {
    run: {
      id: '15a05a8b-16b3-4eea-be81-3b0d8737a91e',
      status,
      verdict: 'unknown',
      repo_full_name: 'MsysTechnologiesllc/Aziron',
      pr_number: 372,
      pr_title: 'fix: Move the generate image tool',
      created_at: '2026-06-24T04:00:00Z',
      report_summary: {
        selected: 0,
        executed: 0,
        passed: 0,
        failed: 0,
      },
    },
    stages: [
      { id: 'resolve', name: 'Resolve PR', status: 'completed', duration_ms: 1400 },
      { id: 'graph', name: 'Change graph', status: stageStatus },
      {
        id: 'tests',
        name: 'Select tests',
        status: stageStatus === 'running' ? 'pending' : 'completed',
      },
    ],
    artifacts: [],
    selection: [],
  };
}

function renderDetail(status = 'running', stageStatus) {
  mocks.pulseApi.testRun.mockResolvedValue(bundleFor(status, stageStatus));
  mocks.pulseApi.runLens.mockResolvedValue({});

  return render(
    <MemoryRouter initialEntries={['/pulse/runs/15a05a8b-16b3-4eea-be81-3b0d8737a91e']}>
      <Routes>
        <Route path="/pulse/runs/:runId" element={<PulseRunDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PulseRunDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the active progress line while the run timeline is still in progress', async () => {
    renderDetail('running');

    await waitFor(() => {
      expect(screen.getByTestId('pulse-run-active-progress')).toBeInTheDocument();
    });
    expect(screen.getByText('UNKNOWN')).toBeInTheDocument();
  });

  it('keeps the active progress line while any timeline stage is still running', async () => {
    renderDetail('completed', 'running');

    await waitFor(() => {
      expect(screen.getByTestId('pulse-run-active-progress')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Change graph')).toBeInTheDocument();
  });

  it('hides the active progress line once the run timeline is complete', async () => {
    renderDetail('completed');

    await waitFor(() => {
      expect(screen.getByText('completed')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('pulse-run-active-progress')).not.toBeInTheDocument();
  });

  it('provides prototype section navigation for the run detail content', async () => {
    renderDetail('completed');

    await screen.findByText('completed');
    const navigation = screen.getByRole('navigation', { name: 'Run detail sections' });
    const signalChainButton = screen.getByRole('button', { name: /SignalChain/i });

    expect(navigation).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Summary' })).toHaveAttribute(
      'aria-current',
      'location'
    );

    fireEvent.click(signalChainButton);

    expect(signalChainButton).toHaveAttribute('aria-current', 'location');
    expect(screen.getByRole('region', { name: 'SignalChain' })).toHaveAttribute(
      'id',
      'run-detail-signalchain'
    );
  });

  it('shows API load failures separately from a missing run', async () => {
    const error = new Error('Invalid or expired token');
    error.status = 401;
    mocks.pulseApi.testRun.mockRejectedValue(error);
    mocks.pulseApi.runLens.mockResolvedValue({});

    render(
      <MemoryRouter initialEntries={['/pulse/runs/15a05a8b-16b3-4eea-be81-3b0d8737a91e']}>
        <Routes>
          <Route path="/pulse/runs/:runId" element={<PulseRunDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load run')).toBeInTheDocument();
    });
    expect(screen.getByText(/HTTP 401: Invalid or expired token/)).toBeInTheDocument();
    expect(screen.queryByText('Run not found')).not.toBeInTheDocument();
  });

  it('renders the durable UT fix flow link when the report carries the flow ids', async () => {
    const bundle = bundleFor('completed');
    bundle.run.report_summary = {
      ...bundle.run.report_summary,
      fix_flow_run_id: '67b22af4-960f-4757-a7bc-e6a6d16a397a',
      fix_flow_definition_id: '9aaea881-afca-4eaf-b9eb-b207eab68794',
    };
    mocks.pulseApi.testRun.mockResolvedValue(bundle);
    mocks.pulseApi.runLens.mockResolvedValue({});

    render(
      <MemoryRouter initialEntries={['/pulse/runs/15a05a8b-16b3-4eea-be81-3b0d8737a91e']}>
        <Routes>
          <Route path="/pulse/runs/:runId" element={<PulseRunDetail />} />
        </Routes>
      </MemoryRouter>
    );

    const link = await screen.findByTestId('ut-fix-flow-link');
    expect(link.closest('a')).toHaveAttribute(
      'href',
      '/pulse/flows/9aaea881-afca-4eaf-b9eb-b207eab68794/runs/67b22af4-960f-4757-a7bc-e6a6d16a397a'
    );
  });

  it('omits the UT fix flow link when the report has no fix-flow ids', async () => {
    mocks.pulseApi.testRun.mockResolvedValue(bundleFor('completed'));
    mocks.pulseApi.runLens.mockResolvedValue({});

    render(
      <MemoryRouter initialEntries={['/pulse/runs/15a05a8b-16b3-4eea-be81-3b0d8737a91e']}>
        <Routes>
          <Route path="/pulse/runs/:runId" element={<PulseRunDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(mocks.pulseApi.testRun).toHaveBeenCalled());
    expect(screen.queryByTestId('ut-fix-flow-link')).not.toBeInTheDocument();
  });
});
