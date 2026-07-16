import { describe, expect, it, vi } from 'vitest';

import {
  buildActivityRows,
  buildAttentionItems,
  buildFleetStats,
  buildRepoSummary,
  buildTestRunStats,
} from '../pulseDashboardData';

describe('pulseDashboardData', () => {
  it('builds attention items from repo setup, calibration, review, and backlog state', () => {
    const onCalibrate = vi.fn();
    const onOpenDrilldown = vi.fn();
    const onStartFromInbox = vi.fn();

    const items = buildAttentionItems({
      connections: [],
      dashboard: { labelled_runs: 12, failed_sessions: 3, completed_sessions: 7, fixes_applied: 2 },
      firstReviewCandidate: {
        id: 'pr-1',
        title: 'Review me',
        repo_full_name: 'org/repo',
        status: 'open',
      },
      isCalibrating: false,
      onCalibrate,
      onOpenDrilldown,
      onStartFromInbox,
      repoSummary: { totalRepos: 4, indexedRepos: 2, repoLinks: 0 },
      runtimeStatus: { value: 'k8s', detail: 'warm pool offline' },
      syncedCount: 9,
      testRunStats: { recall: 'n/a' },
      unassignedBacklog: 5,
    });

    expect(items.map((item) => item.key)).toEqual([
      'repo-links',
      'risk-model',
      'failed-sessions',
      'review-pr-1',
      'inbox-backlog',
    ]);
    expect(items[1].actionLabel).toBe('Calibrate');
    expect(items[3].title).toContain('awaiting first review');
    expect(items[4].detail).toContain('9 items synced');
  });

  it('normalizes activity rows and drops sessions already represented by flow runs', () => {
    const rows = buildActivityRows({
      flowRuns: [
        {
          id: 'flow-1',
          flow_definition_id: 'fd-1',
          status: 'running',
          created_at: '2026-06-06T00:00:00Z',
          trigger_url: 'https://github.com/org/repo/issues/123',
          repo_full_name: 'org/repo',
          current_node_id: 'coder',
        },
      ],
      sessions: [
        {
          id: 'session-1',
          session_type: 'fix',
          status: 'failed',
          title: 'MsysTechnologiesllc/repo fix session',
          created_at: '2026-06-05T00:00:00Z',
          error_message: 'boom',
        },
        {
          id: 'session-2',
          session_type: 'rca',
          status: 'completed',
          title: 'Hidden flow child',
          created_at: '2026-06-07T00:00:00Z',
          flow_run_id: 'flow-1',
        },
      ],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      key: 'flow-flow-1',
      title: 'issue #123 - repo',
      type: 'flow',
    });
    expect(rows[1]).toMatchObject({
      key: 'session-1',
      title: 'repo fix session',
      bucket: 'cancelled',
    });
    expect(rows[1].fullTitle).toContain('boom');
  });

  it('prefers server dashboard totals for test-run stats and counts queued runs as running activity', () => {
    const stats = buildTestRunStats({
      dashboard: {
        test_runs_today: 8,
        standing_red: 3,
        flake_quarantined: 2,
        risk_recall: 0.83,
      },
      now: new Date('2026-07-02T12:00:00Z'),
      testRuns: [
        {
          id: 'run-1',
          created_at: '2026-07-02T01:00:00Z',
          status: 'queued',
          verdict: 'pass',
        },
        {
          id: 'run-2',
          created_at: '2026-07-02T03:00:00Z',
          status: 'running',
          verdict: 'pass',
        },
        {
          id: 'run-3',
          created_at: '2026-07-02T04:00:00Z',
          status: 'completed',
          verdict: 'pass',
        },
        {
          id: 'run-4',
          created_at: '2026-07-01T01:00:00Z',
          status: 'failed',
          verdict: 'fail_flake_quarantined',
        },
      ],
    });

    expect(stats.running).toBe(2);
    expect(stats).toEqual({
      runsToday: 8,
      attention: 3,
      running: 2,
      flakeQuarantined: 2,
      recall: '83%',
    });
  });

  it('summarizes repository intelligence with dashboard totals when available', () => {
    const summary = buildRepoSummary({
      dashboard: {
        indexed_repos: 5,
        repositories: 7,
        indexed_symbols: 1234,
        repo_links: 6,
      },
      repoIntelligence: [
        {
          repo_full_name: 'org/repo-a',
          status: 'ready',
          file_count: 20,
          symbol_count: 200,
          edge_count: 400,
        },
        {
          repo_full_name: 'org/repo-b',
          status: 'indexing',
          file_count: 10,
          symbol_count: 100,
          edge_count: 300,
        },
      ],
      connections: [{ id: 'gc1' }],
    });

    expect(summary).toEqual({
      ready: 1,
      indexing: 1,
      files: 30,
      symbols: 300,
      edges: 700,
      indexedRepos: 5,
      totalRepos: 7,
      indexedSymbols: 1234,
      repoLinks: 6,
    });
  });

  it('builds fleet stats with drilldown actions and runtime detail', () => {
    const onOpenDrilldown = vi.fn();

    const stats = buildFleetStats({
      dashboard: {
        active_sessions: 5,
        test_runs_7d_avg: 14,
        pr_reviews: 9,
        completed_sessions: 10,
        failed_sessions: 3,
        fix_sessions: 2,
      },
      testRunStats: {
        runsToday: 12,
        attention: 3,
        running: 2,
        flakeQuarantined: 1,
        recall: '91%',
      },
      runtimeStatus: { value: 'k8s', detail: '3 runners live · 8 free slots' },
      onOpenDrilldown,
    });

    expect(stats).toHaveLength(5);
    expect(stats[0]).toMatchObject({
      label: 'Runs today',
      value: 12,
      detail: '2 queued · 3 running',
      note: '14 7-day avg',
    });
    expect(stats[3]).toMatchObject({
      label: 'PR Reviews',
      value: 9,
      detail: 'all time',
      note: '10 completed · 3 failed · 2 fixes',
    });
    expect(stats[4]).toMatchObject({
      label: 'Risk model',
      value: '91%',
      status: 'shadow',
      note: 'recall not yet calibrated · k8s runtime',
    });

    stats[3].onClick();
    expect(onOpenDrilldown).toHaveBeenCalledWith('pr_reviews');
  });
});
