import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import PulseRuns from '../PulseRuns';
import { pulseApi } from '@/services/pulseApiService';
import { toast } from 'sonner';
import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

vi.mock('@/pages/Pulse/PulseStartRun', () => ({
  PulseStartRunDialog: ({ open }) => (open ? <div data-testid="pulse-start-run-dialog" /> : null),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    testRuns: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
  },
}));

function renderPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={['/pulse/runs']}>
      <Routes>
        <Route path="/pulse/runs" element={<PulseRuns />} />
      </Routes>
    </MemoryRouter>
  );
}

function makeRun(overrides = {}) {
  return {
    id: 'run-1',
    status: 'completed',
    verdict: 'pass',
    created_at: '2026-07-02T10:00:00Z',
    completed_at: '2026-07-02T10:05:00Z',
    pr_number: 42,
    pr_title: 'Refactor pulse runs route',
    repo_full_name: 'acme/demo',
    head_sha: 'abcdef123456',
    selection_mode: 'pulse_selected',
    report_summary: {
      run_number: 7,
      selected: 12,
      total_candidates: 40,
      ranked: 40,
      impacted: 'acme/demo - PR 42',
      spend: '$0.28',
      tokens: '12.4K',
      note: 'Selection completed',
    },
    ...overrides,
  };
}

describe('PulseRuns', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('loads runs via TanStack Query and renders mapped table content', async () => {
    pulseApi.testRuns.mockResolvedValue({
      runs: [
        makeRun(),
        makeRun({
          id: 'run-2',
          status: 'running',
          verdict: 'unknown',
          pr_number: 43,
          pr_title: 'Queue next selection',
          report_summary: {
            run_number: 8,
            selected: 6,
            total_candidates: 25,
            ranked: 0,
          },
        }),
      ],
    });

    renderPage();

    expect(await screen.findByText('#7')).toBeInTheDocument();
    expect(screen.getAllByText('Refactor pulse runs route').length).toBeGreaterThan(0);
    expect(screen.getAllByText('RUNNING').length).toBeGreaterThan(0);
    expect(pulseApi.testRuns).toHaveBeenCalledWith({ limit: 200 });
  });

  it('filters the rendered rows by search text', async () => {
    pulseApi.testRuns.mockResolvedValue({
      runs: [
        makeRun(),
        makeRun({
          id: 'run-2',
          pr_number: 77,
          pr_title: 'Flake fix only',
          source_type: 'flake_fix',
          report_summary: { run_number: 9, selected: 1, total_candidates: 1, ranked: 1 },
        }),
      ],
    });

    renderPage();

    expect((await screen.findAllByText('Flake fix only')).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByPlaceholderText('Search run #, PR, commit, test...'), {
      target: { value: 'flake fix only' },
    });

    expect(screen.getAllByText('Flake fix only').length).toBeGreaterThan(0);
    expect(screen.queryByText('Refactor pulse runs route')).not.toBeInTheDocument();
  });

  it('shows a toast and empty state when the query fails', async () => {
    pulseApi.testRuns.mockRejectedValue(new Error('runs unavailable'));

    renderPage();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('runs unavailable');
    });
    expect(await screen.findByText('No Pulse test runs yet.')).toBeInTheDocument();
  });

  it('switches between the responsive list and board views', async () => {
    pulseApi.testRuns.mockResolvedValue({ runs: [makeRun()] });

    renderPage();

    await screen.findAllByText('Refactor pulse runs route');
    const boardButton = screen.getByRole('button', { name: 'Board' });
    fireEvent.click(boardButton);

    expect(boardButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: 'Passed' })).toBeInTheDocument();
  });

  it('opens a selected run in the side inspector with a full-run link', async () => {
    pulseApi.testRuns.mockResolvedValue({
      runs: [
        makeRun({
          report_summary: {
            run_number: 7,
            selected: 3,
            total_candidates: 483,
            diff_coverage: 33.333333333333336,
          },
        }),
      ],
    });

    renderPage();

    const runButton = await screen.findByRole('button', { name: '#7' });
    fireEvent.click(runButton);

    expect(screen.getByRole('complementary', { name: 'Run #7 details' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open full run/i })).toHaveAttribute(
      'href',
      '/pulse/runs/run-1'
    );
    expect(screen.getByText('33.3%')).toBeInTheDocument();
  });

  it('resets the inspector scroll position when another run is selected', async () => {
    pulseApi.testRuns.mockResolvedValue({
      runs: [
        makeRun(),
        makeRun({
          id: 'run-2',
          pr_number: 43,
          report_summary: { run_number: 8, selected: 2, total_candidates: 8 },
        }),
      ],
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '#7' }));
    const inspectorScroll = screen.getByTestId('run-inspector-scroll');
    inspectorScroll.scrollTop = 240;

    fireEvent.click(screen.getByRole('button', { name: '#8' }));

    expect(inspectorScroll).toHaveProperty('scrollTop', 0);
    expect(screen.getByRole('complementary', { name: 'Run #8 details' })).toBeInTheDocument();
  });
});
