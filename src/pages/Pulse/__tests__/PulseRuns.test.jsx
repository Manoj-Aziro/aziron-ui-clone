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
    expect(screen.getByText('Refactor pulse runs route')).toBeInTheDocument();
    expect(screen.getByText('Running now')).toBeInTheDocument();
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

    expect(await screen.findByText('Flake fix only')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search run #, PR, commit, test...'), {
      target: { value: 'flake fix only' },
    });

    expect(screen.getByText('Flake fix only')).toBeInTheDocument();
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
});
