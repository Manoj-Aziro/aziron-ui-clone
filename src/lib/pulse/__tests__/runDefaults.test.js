import { describe, expect, it } from 'vitest';

import { runtimeStatusLabel, testRunDefaults } from '@/lib/pulse/runDefaults';

describe('pulse run defaults', () => {
  it('derives defaults from test-control settings and fleet capacity', () => {
    const defaults = testRunDefaults({
      settings: {
        settings: {
          risk_budget: { default_budget: 'aggressive' },
          selection: { include_quarantined: true },
          runtime: {
            pool: 'gpu-ut',
            pools: ['gpu-ut', 'cpu-ut'],
            runner_count: 8,
            max_runner_count: 12,
          },
          rollout: { 'org/repo': 'advisory' },
        },
      },
      fleet: {
        capacity: {
          slots_total: 10,
          slots_busy: 7,
          slots_free: 3,
          runners_ready: 1,
          runners_busy: 2,
        },
      },
      repoFullName: 'org/repo',
      selectedTestCount: 5,
    });

    expect(defaults).toMatchObject({
      riskBudget: 'aggressive',
      includeQuarantined: true,
      runtimePool: 'gpu-ut',
      runtimePools: ['gpu-ut', 'cpu-ut', 'k8s-pr-pipelines'],
      runnerCount: 3,
      maxRunnerCount: 3,
      rolloutMode: 'advisory',
    });
  });

  it('falls back without inventing fleet availability', () => {
    expect(runtimeStatusLabel(null)).toEqual({
      value: 'unavailable',
      note: 'fleet API unavailable',
      live: false,
    });
  });
});
