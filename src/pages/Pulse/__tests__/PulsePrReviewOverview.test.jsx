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

let autoIntersect = false;
let observerInstances = [];

class MockIntersectionObserver {
  constructor(callback) {
    this.callback = callback;
    this.observedElements = new Set();
    observerInstances.push(this);
  }

  disconnect() {
    this.observedElements.clear();
  }

  observe(element) {
    this.observedElements.add(element);
    if (autoIntersect) {
      this.callback([{ target: element, isIntersecting: true, intersectionRatio: 1 }], this);
    }
  }

  unobserve(element) {
    this.observedElements.delete(element);
  }

  takeRecords() {
    return [];
  }
}

function resetIntersectionObserver({ intersect = false } = {}) {
  autoIntersect = intersect;
  observerInstances = [];
  window.IntersectionObserver = MockIntersectionObserver;
  window.global.IntersectionObserver = MockIntersectionObserver;
}

function triggerSection(label) {
  for (const observer of observerInstances) {
    for (const element of observer.observedElements) {
      if (element.getAttribute('aria-label') === label) {
        observer.callback(
          [{ target: element, isIntersecting: true, intersectionRatio: 1 }],
          observer
        );
        return;
      }
    }
  }

  throw new Error(`No observed section found for "${label}"`);
}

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
    resetIntersectionObserver();
    mockEmptyResponses();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders a loading skeleton while summary data is loading', () => {
    pulseApi.dashboard.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByLabelText('Loading PR review overview')).toBeInTheDocument();
  });

  it('defers gated overview sections without fan-out review hydration', async () => {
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
          pr_review: {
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
          },
        },
      ],
    });

    renderPage();

    expect(await screen.findByText('Completed reviews')).toBeInTheDocument();
    expect(pulseApi.inbox).not.toHaveBeenCalled();
    expect(pulseApi.prReview).not.toHaveBeenCalled();

    triggerSection('Needs attention');

    await waitFor(() => {
      expect(pulseApi.inbox).toHaveBeenCalledWith({ status: 'all', limit: 200 });
    });
    expect(await screen.findByText('1 open PR waiting in the review inbox')).toBeInTheDocument();
    expect(pulseApi.prReview).not.toHaveBeenCalled();

    triggerSection('PR review analytics');

    expect(await screen.findByText('acme/demo')).toBeInTheDocument();
    expect(screen.getByText('1.2K · 1 PRs')).toBeInTheDocument();
    expect(pulseApi.prReview).not.toHaveBeenCalled();

    triggerSection('Live review stream');

    const streamLink = await screen.findByRole('link', {
      name: 'Open review demo #42: Tighten PR review overview',
    });
    expect(streamLink).toHaveAttribute('href', '/pulse/sessions/s1');
  });

  it('renders empty states after all gated sections become visible', async () => {
    resetIntersectionObserver({ intersect: true });

    renderPage();

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    expect(
      screen.getByText('No failed runs, blocking findings, or waiting PRs right now.')
    ).toBeInTheDocument();
    expect(screen.getByText('No repository activity in this range yet.')).toBeInTheDocument();
    expect(screen.getByText('No reviews in the last 7d')).toBeInTheDocument();
    expect(pulseApi.sessions).toHaveBeenCalledWith({ metric: 'pr_reviews', limit: 200 });
  });

  it('shows an empty dashboard and reports toast errors when loading fails', async () => {
    pulseApi.dashboard.mockRejectedValue(new Error('dashboard unavailable'));

    renderPage();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('dashboard unavailable');
    });
    expect(await screen.findByText('Completed reviews')).toBeInTheDocument();
  });
});
