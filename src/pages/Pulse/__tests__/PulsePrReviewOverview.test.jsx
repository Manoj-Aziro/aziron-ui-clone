import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import PulsePrReviewOverview from '../PulsePrReviewOverview';
import { pulseApi } from '@/services/pulseApiService';
import { toast } from 'sonner';
import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

vi.mock('@/components/app-layout', () => ({
  useHeaderActions: () => ({ setHideAppHeader: vi.fn() }),
}));

vi.mock('@/components/pulse/PulseCommandPalette', () => ({
  default: ({ open }) => (open ? <div data-testid="pulse-command-palette" /> : null),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    dashboard: vi.fn(),
    inbox: vi.fn(),
    sessions: vi.fn(),
    gitConnections: vi.fn(),
    prReview: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
  },
}));

function renderPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={['/pulse/pr-review']}>
      <Routes>
        <Route path="/pulse/pr-review" element={<PulsePrReviewOverview />} />
      </Routes>
    </MemoryRouter>
  );
}

function mockEmptyResponses() {
  pulseApi.dashboard.mockResolvedValue({});
  pulseApi.inbox.mockResolvedValue({ items: [] });
  pulseApi.sessions.mockResolvedValue({ sessions: [] });
  pulseApi.gitConnections.mockResolvedValue({ connections: [] });
  pulseApi.prReview.mockResolvedValue(null);
}

describe('PulsePrReviewOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEmptyResponses();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders a loading skeleton while PR review data is loading', () => {
    pulseApi.dashboard.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByLabelText('Loading PR review overview')).toBeInTheDocument();
  });

  it('renders empty states when live PR review data has no sessions', async () => {
    renderPage();

    expect(
      await screen.findByText('No PR review sessions found in the loaded data.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Repository names are not available in the loaded PR review data.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('No live PR review attention items in the loaded data.')
    ).toBeInTheDocument();
    expect(pulseApi.sessions).toHaveBeenCalledWith({ metric: 'pr_reviews', limit: 200 });
  });

  it('maps successful Pulse responses into metrics, stream, and repository sections', async () => {
    const now = new Date().toISOString();
    pulseApi.dashboard.mockResolvedValue({ pr_reviews: 1 });
    pulseApi.inbox.mockResolvedValue({
      items: [{ id: 'inbox-1', item_type: 'pull_request', status: 'open' }],
    });
    pulseApi.sessions.mockResolvedValue({
      sessions: [
        {
          id: 's1',
          status: 'completed',
          created_at: now,
          completed_at: now,
          repo_full_name: 'acme/demo',
          pr_number: 42,
          metadata: {
            llm_usage: {
              model: 'gpt-review',
              total_tokens: 1200,
              cost_usd: 0.12,
            },
          },
        },
      ],
    });
    pulseApi.gitConnections.mockResolvedValue({ connections: [{ id: 'repo-1' }] });
    pulseApi.prReview.mockResolvedValue({
      verdict: 'approve',
      repo_full_name: 'acme/demo',
      pr_number: 42,
      summary: { title: 'Tighten PR review overview' },
      findings: {
        comments: [
          { id: 'f1', severity: 'warning' },
          { id: 'f2', severity: 'info' },
        ],
      },
    });

    renderPage();

    expect(await screen.findByText('demo #42')).toBeInTheDocument();
    expect(screen.getByText('Tighten PR review overview')).toBeInTheDocument();
    expect(screen.getByText('acme/demo')).toBeInTheDocument();
    expect(screen.getByText('1.2K · 1 PRs')).toBeInTheDocument();
    expect(screen.getByText('1 open PR inbox items can be reviewed')).toBeInTheDocument();
    expect(pulseApi.prReview).toHaveBeenCalledWith('s1');
  });

  it('shows an empty dashboard and reports toast errors when loading fails', async () => {
    pulseApi.dashboard.mockRejectedValue(new Error('dashboard unavailable'));

    renderPage();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('dashboard unavailable');
    });
    expect(
      await screen.findByText('No PR review sessions found in the loaded data.')
    ).toBeInTheDocument();
  });
});
