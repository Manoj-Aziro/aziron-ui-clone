import { screen, cleanup, waitFor } from '@testing-library/react';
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
    await waitFor(() => expect(val(container, 'prs_reviewed')).toBe('9'));
    expect(val(container, 'runs_today')).toBe('11');
    expect(val(container, 'findings_per_pr')).toBe('1.11');
    expect(val(container, 'review_success_pct')).toBe('81.82%');
  });

  it('renders a pending "—" for metrics with no data source (never a fake 0)', async () => {
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);
    await waitFor(() => expect(val(container, 'prs_reviewed')).toBe('9'));
    expect(val(container, 'review_coverage_pct')).toBe('—');
    expect(val(container, 'ttfr_p50_minutes')).toBe('—');
    expect(val(container, 'cost_per_review_usd')).toBe('—');
  });

  it('renders the four Overview sections in the approved order', () => {
    const { container } = renderWithQueryClient(<PulseOverviewDraft />);
    const sections = Array.from(container.querySelectorAll('[data-section]')).map((el) =>
      el.getAttribute('data-section')
    );
    expect(sections).toEqual(['live-operations', 'needs-attention', 'review-metrics', 'quality']);
  });
});
