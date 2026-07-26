import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

// Mock the shared axios client so the draft page renders against endpoint-shaped
// data (mirrors the real activity/summary, metrics/summary, metrics/quality
// payloads). The live per-metric E2E asserts the same hooks against stg01/local.
vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn((path) => {
      if (path.includes('activity/summary'))
        return Promise.resolve({
          data: {
            runs_today: 11,
            running: 0,
            queued: 0,
            standing_red: 0,
            flake_quarantine: 0,
            failed_today: 2,
          },
        });
      if (path.includes('metrics/summary'))
        return Promise.resolve({
          data: {
            prs_reviewed: 9,
            repos_reviewed: 2,
            findings_per_pr: 1.11,
            review_success_pct: 81.82,
            verdicts: { approve: 3, comment: 2, request_changes: 4 },
            gate_blocks: 0,
            exemptions: 0,
            review_coverage_pct: null,
            ttfr_p50_minutes: null,
            fix_rate_pct: null,
            jira_linked_pct: null,
            cost_per_review_usd: null,
          },
        });
      if (path.includes('metrics/quality'))
        return Promise.resolve({
          data: {
            reviews: 9,
            total_findings: 10,
            findings_per_pr: 1.11,
            by_severity: [{ severity: 'warning', count: 10 }],
            by_category: [{ category: 'uncategorized', count: 10 }],
            verdicts: { approve: 3, comment: 2, request_changes: 4 },
            false_positive_pct: null,
            acceptance_pct: null,
          },
        });
      return Promise.resolve({ data: {} });
    }),
  },
}));

import PulseOverviewDraft from '../PulseOverviewDraft';

afterEach(cleanup);

const val = (container, key) =>
  container.querySelector(`[data-metric="${key}"] .value`)?.textContent;

// The below-the-fold sections are wrapped in OverviewViewportSection, which defers
// mounting until IntersectionObserver reports the element is near the viewport.
// Tests that need those sections to fetch/render must explicitly trigger visibility.
const showAllSections = () => {
  act(() => {
    window.IntersectionObserver.triggerAll(true);
  });
};

describe('PulseOverviewDraft (real-data wiring)', () => {
  it('renders the mandatory draft label and every tab in order', () => {
    renderWithQueryClient(<PulseOverviewDraft />);
    expect(screen.getAllByText(/draft/i).length).toBeGreaterThan(0);
    const tabs = screen.getAllByRole('tab').map((el) => el.getAttribute('data-tab'));
    expect(tabs).toEqual([
      'overview-draft',
      'review-performance',
      'fixes',
      'test-health',
      'cost',
      'governance',
      'repositories',
      'operations',
      'metric-catalog',
    ]);
  });

  it('renders REAL metric values from the endpoints', async () => {
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);
    showAllSections();
    await waitFor(() => expect(val(container, 'prs_reviewed')).toBe('9'));
    expect(val(container, 'runs_today')).toBe('11');
    expect(val(container, 'findings_per_pr')).toBe('1.11');
    expect(val(container, 'review_success_pct')).toBe('81.82%');
  });

  it('renders a pending "—" for metrics with no data source (never a fake 0)', async () => {
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);
    showAllSections();
    await waitFor(() => expect(val(container, 'prs_reviewed')).toBe('9'));
    expect(val(container, 'review_coverage_pct')).toBe('—');
    expect(val(container, 'ttfr_p50_minutes')).toBe('—');
    expect(val(container, 'cost_per_review_usd')).toBe('—');
  });

  it('dedupes fetches for metrics shared by sibling sections (summary, quality, quality-trends)', async () => {
    const apiClient = (await import('@/lib/apiClient')).default;
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);
    showAllSections();
    await waitFor(() => expect(val(container, 'prs_reviewed')).toBe('9'));

    // OverviewReviewMetricsSection and OverviewQualitySection both call useMetric('summary', ...);
    // OverviewQualitySection and OverviewQualityBreakdownSection both call
    // useMetric('quality', ...) and useMetric('quality-trends', ...). Each pair shares one
    // queryKey, so React Query must dedupe them into a single request, not fetch twice.
    const summaryCalls = apiClient.get.mock.calls.filter(([path]) =>
      path.includes('metrics/summary')
    );
    const qualityCalls = apiClient.get.mock.calls.filter(
      ([path]) => path.includes('metrics/quality') && !path.includes('quality-trends')
    );
    const qualityTrendsCalls = apiClient.get.mock.calls.filter(([path]) =>
      path.includes('quality-trends')
    );
    expect(summaryCalls).toHaveLength(1);
    expect(qualityCalls).toHaveLength(1);
    expect(qualityTrendsCalls).toHaveLength(1);
  });

  it('renders the seven Overview sections in the approved order', () => {
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);
    const sections = Array.from(container.querySelectorAll('[data-section]')).map((el) =>
      el.getAttribute('data-section')
    );
    expect(sections).toEqual([
      'live-operations',
      'needs-attention',
      'review-metrics',
      'quality',
      'quality-breakdown',
      'root-cause-analysis',
      'live-stream',
    ]);
  });

  it('defers mounting and fetching below-the-fold sections until they enter the viewport', async () => {
    const apiClient = (await import('@/lib/apiClient')).default;
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);

    // The first two sections mount immediately.
    expect(container.querySelector('[data-section="live-operations"]')).toBeInTheDocument();
    expect(container.querySelector('[data-section="needs-attention"]')).toBeInTheDocument();

    // Below-the-fold sections are still placeholder shells; their data has not been fetched.
    expect(container.querySelector('[data-metric="risk_recall"]')).not.toBeInTheDocument();
    const rcaCallsBefore = apiClient.get.mock.calls.filter(([path]) =>
      path.includes('metrics/rca')
    );
    expect(rcaCallsBefore).toHaveLength(0);

    // Simulate the viewport scrolling down.
    showAllSections();

    // Root-cause analysis section mounts and fetches once visible.
    await waitFor(() => {
      expect(container.querySelector('[data-metric="rcas_completed"]')).toBeInTheDocument();
    });
    const rcaCallsAfter = apiClient.get.mock.calls.filter(([path]) => path.includes('metrics/rca'));
    expect(rcaCallsAfter).toHaveLength(1);
  });
});
