import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFlowListFilters } from '../useFlowListFilters';

const makeFlow = (overrides = {}) => ({
  name: 'Flow',
  description: '',
  visibility: 'private',
  status: 'ok',
  ...overrides,
});

const sampleFlows = [
  makeFlow({ name: 'Alpha Public', description: 'first', visibility: 'public', status: 'ok' }),
  makeFlow({ name: 'Beta Private', description: 'second pipeline', visibility: 'private', status: 'ok' }),
  makeFlow({ name: 'Gamma Error', description: 'broken', visibility: 'public', status: 'error' }),
  makeFlow({
    name: 'Delta Failed',
    description: 'execution',
    visibility: 'private',
    status: 'ok',
    last_execution: { status: 'failed' },
  }),
];

describe('useFlowListFilters - initial state and counts (no metadata)', () => {
  it('initializes with empty search and null stat filter', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    expect(result.current.searchQuery).toBe('');
    expect(result.current.statFilter).toBeNull();
    expect(result.current.filteredFlows).toHaveLength(4);
  });

  it('derives total/public/private/error counts from flows when metadata is null', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    expect(result.current.total).toBe(4);
    expect(result.current.publicN).toBe(2); // Alpha + Gamma
    expect(result.current.privateN).toBe(2); // Beta + Delta
    // Gamma (status error) + Delta (last_execution failed)
    expect(result.current.errorN).toBe(2);
  });

  it('handles an empty flows array', () => {
    const { result } = renderHook(() => useFlowListFilters([]));

    expect(result.current.total).toBe(0);
    expect(result.current.publicN).toBe(0);
    expect(result.current.privateN).toBe(0);
    expect(result.current.errorN).toBe(0);
    expect(result.current.filteredFlows).toEqual([]);
  });
});

describe('useFlowListFilters - metadata-driven counts', () => {
  it('uses finite metadata values for counts', () => {
    const metadata = {
      total_items: 99,
      total_public_flows: 7,
      total_private_flows: 3,
      flows_execution_in_failed_count: 5,
    };
    const { result } = renderHook(() => useFlowListFilters(sampleFlows, metadata));

    expect(result.current.total).toBe(99);
    expect(result.current.publicN).toBe(7);
    expect(result.current.privateN).toBe(3);
    expect(result.current.errorN).toBe(5);
  });

  it('falls back to computed counts when metadata fields are non-finite', () => {
    const metadata = {
      total_items: null,
      total_public_flows: undefined,
      total_private_flows: NaN,
      flows_execution_in_failed_count: 'x',
    };
    const { result } = renderHook(() => useFlowListFilters(sampleFlows, metadata));

    expect(result.current.total).toBe(4);
    expect(result.current.publicN).toBe(2);
    expect(result.current.privateN).toBe(2);
    expect(result.current.errorN).toBe(2);
  });

  it('treats zero metadata values as finite (does not fall back)', () => {
    const metadata = {
      total_items: 0,
      total_public_flows: 0,
      total_private_flows: 0,
      flows_execution_in_failed_count: 0,
    };
    const { result } = renderHook(() => useFlowListFilters(sampleFlows, metadata));

    expect(result.current.total).toBe(0);
    expect(result.current.publicN).toBe(0);
    expect(result.current.privateN).toBe(0);
    expect(result.current.errorN).toBe(0);
  });
});

describe('useFlowListFilters - search filtering', () => {
  it('filters by name (case-insensitive, trimmed)', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setSearchQuery('  ALPHA  ');
    });

    expect(result.current.filteredFlows).toHaveLength(1);
    expect(result.current.filteredFlows[0].name).toBe('Alpha Public');
  });

  it('filters by description', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setSearchQuery('pipeline');
    });

    expect(result.current.filteredFlows).toHaveLength(1);
    expect(result.current.filteredFlows[0].name).toBe('Beta Private');
  });

  it('returns all flows for an empty/whitespace-only search', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setSearchQuery('    ');
    });

    expect(result.current.filteredFlows).toHaveLength(4);
  });

  it('returns no flows when nothing matches the search', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setSearchQuery('no-such-flow');
    });

    expect(result.current.filteredFlows).toHaveLength(0);
  });

  it('handles flows with missing name/description fields during search', () => {
    const flows = [{ visibility: 'public' }, makeFlow({ name: 'Matchme' })];
    const { result } = renderHook(() => useFlowListFilters(flows));

    act(() => {
      result.current.setSearchQuery('matchme');
    });

    expect(result.current.filteredFlows).toHaveLength(1);
    expect(result.current.filteredFlows[0].name).toBe('Matchme');
  });
});

describe('useFlowListFilters - stat filter', () => {
  it('filters to public flows when statFilter is public', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setStatFilter('public');
    });

    expect(result.current.filteredFlows.map((f) => f.name)).toEqual([
      'Alpha Public',
      'Gamma Error',
    ]);
  });

  it('filters to private flows when statFilter is private', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setStatFilter('private');
    });

    expect(result.current.filteredFlows.map((f) => f.name)).toEqual([
      'Beta Private',
      'Delta Failed',
    ]);
  });

  it('filters to failed flows when statFilter is error', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setStatFilter('error');
    });

    expect(result.current.filteredFlows.map((f) => f.name)).toEqual([
      'Gamma Error',
      'Delta Failed',
    ]);
  });

  it('combines stat filter and search query', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setStatFilter('public');
    });
    act(() => {
      result.current.setSearchQuery('gamma');
    });

    expect(result.current.filteredFlows).toHaveLength(1);
    expect(result.current.filteredFlows[0].name).toBe('Gamma Error');
  });
});

describe('useFlowListFilters - toggleStatFilter', () => {
  it('sets the filter when previously null', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.toggleStatFilter('public');
    });

    expect(result.current.statFilter).toBe('public');
  });

  it('clears the filter when toggling the same key', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.toggleStatFilter('public');
    });
    act(() => {
      result.current.toggleStatFilter('public');
    });

    expect(result.current.statFilter).toBeNull();
  });

  it('switches the filter when toggling a different key', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.toggleStatFilter('public');
    });
    act(() => {
      result.current.toggleStatFilter('private');
    });

    expect(result.current.statFilter).toBe('private');
  });
});

describe('useFlowListFilters - statChipClass', () => {
  it('returns base classes for an inactive chip', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    const cls = result.current.statChipClass('public');
    expect(typeof cls).toBe('string');
    expect(cls).toContain('inline-flex');
    expect(cls).not.toContain('font-medium');
  });

  it('adds active classes for the selected chip', () => {
    const { result } = renderHook(() => useFlowListFilters(sampleFlows));

    act(() => {
      result.current.setStatFilter('error');
    });

    const activeCls = result.current.statChipClass('error');
    const inactiveCls = result.current.statChipClass('public');

    expect(activeCls).toContain('font-medium');
    expect(activeCls).toContain('bg-muted');
    expect(inactiveCls).not.toContain('font-medium');
  });
});

describe('useFlowListFilters - isFlowFailed branches via errorN', () => {
  it('counts flows with status "error" regardless of case', () => {
    const flows = [
      makeFlow({ status: 'ERROR' }),
      makeFlow({ status: 'ok' }),
    ];
    const { result } = renderHook(() => useFlowListFilters(flows));
    expect(result.current.errorN).toBe(1);
  });

  it('counts flows with last_execution status "failed" regardless of case', () => {
    const flows = [
      makeFlow({ status: 'ok', last_execution: { status: 'FAILED' } }),
      makeFlow({ status: 'ok', last_execution: { status: 'completed' } }),
    ];
    const { result } = renderHook(() => useFlowListFilters(flows));
    expect(result.current.errorN).toBe(1);
  });

  it('does not count flows with no status or last_execution', () => {
    const flows = [{ visibility: 'public' }, { visibility: 'private' }];
    const { result } = renderHook(() => useFlowListFilters(flows));
    expect(result.current.errorN).toBe(0);
  });
});
