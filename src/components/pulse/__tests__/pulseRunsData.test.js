import { describe, expect, it } from 'vitest';

import { buildRunCounts, filterRuns } from '../runs/pulseRunsData';

const RUNS = [
  {
    key: 'real-verdict',
    display: '#1',
    title: 'Change-induced failure',
    verdict: 'real',
    result: 'fail',
    state: 'done',
    status: 'completed',
    type: 'selection',
  },
  {
    key: 'failed-status',
    display: '#2',
    title: 'Failed without a stored verdict',
    result: 'fail',
    state: 'done',
    status: 'failed',
    type: 'selection',
  },
  {
    key: 'running',
    display: '#3',
    title: 'Execution in progress',
    result: 'running',
    state: 'running',
    status: 'running',
    type: 'selection',
  },
  {
    key: 'blocked',
    display: '#4',
    title: 'Runner pool unavailable',
    result: 'fail',
    state: 'done',
    status: 'blocked',
    type: 'selection',
  },
  {
    key: 'cancelled',
    display: '#5',
    title: 'Cancelled by user',
    result: 'cancelled',
    state: 'done',
    status: 'cancelled',
    type: 'selection',
  },
  {
    key: 'passed',
    display: '#6',
    title: 'Clean validation',
    result: 'pass',
    state: 'done',
    status: 'completed',
    type: 'selection',
  },
  {
    key: 'flake-fix',
    display: '#7',
    title: 'Quarantined suite rerun',
    result: 'pass',
    state: 'done',
    status: 'completed',
    type: 'flake-fix',
  },
];

function keysFor(filter, query = '') {
  return filterRuns(RUNS, { filter, query }).map((run) => run.key);
}

describe('Pulse runs filter taxonomy', () => {
  it.each([
    ['all', RUNS.map((run) => run.key)],
    ['attention', ['real-verdict', 'failed-status', 'running', 'blocked', 'cancelled']],
    ['real', ['real-verdict', 'failed-status']],
    ['blocked', ['blocked', 'cancelled']],
    ['passed', ['passed', 'flake-fix']],
    ['flake-fix', ['flake-fix']],
  ])('filters %s runs using the intended status contract', (filter, expectedKeys) => {
    expect(keysFor(filter)).toEqual(expectedKeys);
  });

  it('does not classify a blocked run as a real failure when its result is fail', () => {
    expect(keysFor('real')).not.toContain('blocked');
    expect(keysFor('blocked')).toContain('blocked');
  });

  it('applies text search after the selected taxonomy filter', () => {
    expect(keysFor('attention', 'pool unavailable')).toEqual(['blocked']);
    expect(keysFor('passed', 'pool unavailable')).toEqual([]);
  });

  it('builds exact badge counts from the same predicates used by filtering', () => {
    expect(buildRunCounts(RUNS)).toEqual({
      all: 7,
      attention: 5,
      real: 2,
      blocked: 2,
      passed: 2,
      'flake-fix': 1,
    });
  });

  it('keeps every filter count aligned with the number of visible rows', () => {
    const counts = buildRunCounts(RUNS);

    for (const filter of ['all', 'attention', 'real', 'blocked', 'passed', 'flake-fix']) {
      expect(filterRuns(RUNS, { filter, query: '' })).toHaveLength(counts[filter]);
    }
  });
});
