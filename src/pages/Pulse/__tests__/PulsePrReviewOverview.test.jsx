import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
    prReviewOverview: vi.fn(),
    prReviewTraceability: vi.fn(),
    updateTraceabilityMode: vi.fn(),
    createTraceabilityLink: vi.fn(),
    inbox: vi.fn(),
    sessions: vi.fn(),
    gitConnections: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const OVERVIEW = {
  range: '7d',
  kpis: {
    reviews: { value: 272, delta_pct: 12, spark: [1, 2, 3, 4] },
    completed: { value: 89, delta_pct: 4, spark: [1, 2] },
    median_review_minutes: { value: 5.6, delta_minutes: -0.8, spark: [5, 6] },
    blocked: { value: 0, delta: 0, spark: [0, 0] },
    open_queue: { value: 52, delta: 7, spark: [40, 52] },
  },
  attention: { failed: 52, inbox_open: 43, gate_blocked: 3 },
  traceability: {
    mode: 'enforced',
    total: 12,
    linked: 9,
    blocked: 3,
    linked_pct: 75,
    dora_status: 'degraded',
  },
  throughput: {
    categories: ['6d', '5d', '4d', '3d', '2d', '1d', 'today'],
    reviews: [20, 28, 24, 21, 25, 29, 23],
    cleared: [16, 23, 20, 17, 21, 25, 19],
    stats: {
      approve: 15,
      changes_requested: 87,
      comment_only: 39,
      median_minutes: 5.6,
      avg_findings_per_pr: 1.5,
      llm_cost_usd: 8.42,
    },
  },
  substats: {
    completed_reviews: 89,
    inline_comments: 216,
    model_minutes: 5.6,
    tokens_per_note: 26000,
  },
  severity: { critical: 3, high: 31, info: 18, note: 9 },
  verdicts: { approve: 15, comment_only: 39, request_changes: 87 },
  models: [{ name: 'gpt-5-4', share_pct: 68, tokens: 3400000, cost_usd: 150.2 }],
  total_spend_usd: 284.1,
  repos: [{ repo_full_name: 'MayaTechnologies/aziron-ui', reviews: 92, verdict: 'changes' }],
  stream: [
    {
      session_id: 's1',
      repo_full_name: 'project-pulse',
      title: 'Full page scroll position restored',
      verdict: 'comment',
      status: 'completed',
      created_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    },
  ],
};

const TRACEABILITY = {
  settings: { mode: 'enforced' },
  stats: { total: 3, linked: 1, blocked: 2, linked_pct: 33, dora_status: 'degraded' },
  prs: [
    {
      inbox_item_id: 'i-1',
      repo_full_name: 'aziron-api',
      pr_number: 792,
      title: 'Refactor auth middleware session handling',
      author: 'm.torres',
      link: {
        issue_key: 'AZ-1390',
        issue_type: 'Improvement',
        issue_summary: 'Harden proxy session rehydration',
      },
      suggestions: [],
    },
    {
      inbox_item_id: 'i-2',
      repo_full_name: 'aziron-ui',
      pr_number: 874,
      title: 'Hotfix: disable retry banner',
      author: 't.nguyen',
      link: null,
      suggestions: [
        { issue_key: 'UI-561', summary: 'Retry banner shows on transient errors', match_pct: 92 },
      ],
    },
    {
      inbox_item_id: 'i-3',
      repo_full_name: 'pulse-core',
      pr_number: 915,
      title: 'Cache run metadata in redis',
      author: 'j.lin',
      link: null,
      suggestions: [],
    },
  ],
};

function renderPage(initialEntry = '/pulse/pr-review') {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/pulse/pr-review" element={<PulsePrReviewOverview />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PulsePrReviewOverview (PR review workspace)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    pulseApi.prReviewOverview.mockResolvedValue(OVERVIEW);
    pulseApi.prReviewTraceability.mockResolvedValue(TRACEABILITY);
    pulseApi.updateTraceabilityMode.mockResolvedValue({ settings: { mode: 'advisory' } });
    pulseApi.createTraceabilityLink.mockResolvedValue({ link: { issue_key: 'UI-561' } });
    pulseApi.inbox.mockResolvedValue({ items: [] });
    pulseApi.sessions.mockResolvedValue({ sessions: [] });
    pulseApi.gitConnections.mockResolvedValue({ connections: [] });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the dashboard KPIs, attention items and stream from the overview payload', async () => {
    renderPage();

    expect(await screen.findByText('272')).toBeInTheDocument();
    expect(screen.getByText('PRs reviewed')).toBeInTheDocument();
    expect(screen.getByText('Open queue')).toBeInTheDocument();
    expect(screen.getByText(/review sessions failed and need triage/)).toBeInTheDocument();
    expect(
      screen.getByText(/blocked at the merge gate — no Jira issue linked/)
    ).toBeInTheDocument();
    expect(screen.getByText('Traceability guardrail')).toBeInTheDocument();
    expect(screen.getByText('Review throughput')).toBeInTheDocument();
    expect(screen.getByText('$284.10')).toBeInTheDocument();
    expect(screen.getByText('MayaTechnologies/aziron-ui')).toBeInTheDocument();
    expect(screen.getByText('Full page scroll position restored')).toBeInTheDocument();
    expect(pulseApi.prReviewOverview).toHaveBeenCalledWith('7d');
    // traceability console data is lazy — only fetched on the trace tab
    expect(pulseApi.prReviewTraceability).not.toHaveBeenCalled();
  });

  it('changes range via the toggle and persists it', async () => {
    renderPage();
    await screen.findByText('272');

    fireEvent.click(screen.getByRole('button', { name: '30d' }));

    await waitFor(() => expect(pulseApi.prReviewOverview).toHaveBeenCalledWith('30d'));
    expect(window.localStorage.getItem('aziron-pulse-pr-review-range')).toBe('30d');
  });

  it('opens the traceability gate tab, filters blocked PRs and links a suggestion', async () => {
    renderPage();
    await screen.findByText('272');

    fireEvent.click(screen.getByRole('button', { name: /Traceability gate/ }));

    expect(await screen.findByText('Merge gate — open pull requests')).toBeInTheDocument();
    expect(pulseApi.prReviewTraceability).toHaveBeenCalled();
    expect(
      await screen.findByText('Refactor auth middleware session handling')
    ).toBeInTheDocument();
    expect(screen.getAllByText('Merge blocked')).toHaveLength(2);

    // filter to blocked only
    fireEvent.click(screen.getByRole('button', { name: /Blocked by gate/ }));
    expect(screen.queryByText('Refactor auth middleware session handling')).not.toBeInTheDocument();

    // open the link box on #874 and accept the backlog suggestion
    const row = screen.getByTestId('gate-row-874');
    fireEvent.click(within(row).getByRole('button', { name: /Link a Jira issue/ }));
    fireEvent.click(await within(row).findByRole('button', { name: /UI-561/ }));

    await waitFor(() =>
      expect(pulseApi.createTraceabilityLink).toHaveBeenCalledWith(
        expect.objectContaining({
          repo_full_name: 'aziron-ui',
          pr_number: 874,
          issue_key: 'UI-561',
          method: 'suggestion',
        })
      )
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('rejects an invalid manual key without calling the API', async () => {
    renderPage('/pulse/pr-review?view=trace');

    const row = await screen.findByTestId('gate-row-915');
    fireEvent.click(within(row).getByRole('button', { name: /Link a Jira issue/ }));
    const input = within(row).getByLabelText('Jira issue key');
    fireEvent.change(input, { target: { value: 'not-a-key' } });
    fireEvent.click(within(row).getByRole('button', { name: 'Link' }));

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(pulseApi.createTraceabilityLink).not.toHaveBeenCalled();
  });

  it('switches enforcement mode from the policy strip', async () => {
    renderPage('/pulse/pr-review?view=trace');
    await screen.findByText('Merge gate — open pull requests');

    fireEvent.click(screen.getByRole('button', { name: /Advisory/ }));

    await waitFor(() => expect(pulseApi.updateTraceabilityMode).toHaveBeenCalledWith('advisory'));
  });

  it('renders the shift-left journey and its gate CTA switches to the trace tab', async () => {
    renderPage('/pulse/pr-review?view=shift');

    expect(await screen.findByText('Branch created')).toBeInTheDocument();
    expect(screen.getByText('The required check appears')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Open the Traceability Guardrail console/ })
    );
    expect(await screen.findByText('Merge gate — open pull requests')).toBeInTheDocument();
  });

  it('surfaces overview load failures as an error toast', async () => {
    pulseApi.prReviewOverview.mockRejectedValue(new Error('overview exploded'));

    renderPage();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('overview exploded'));
  });
});
