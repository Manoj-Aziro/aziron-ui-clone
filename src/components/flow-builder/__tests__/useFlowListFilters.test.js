import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useFlowListFilters } from '../hooks/useFlowListFilters';

const flows = [
  {
    id: '1',
    name: 'Daily Sales Sync',
    description: 'Pushes invoices to ERP',
    visibility: 'public',
    status: 'ok',
  },
  {
    id: '2',
    name: 'Private Payroll Flow',
    description: 'Runs payroll checks',
    visibility: 'private',
    status: 'ok',
  },
  {
    id: '3',
    name: 'CRM Alert',
    description: 'Notifies team on failed sync',
    visibility: 'public',
    status: 'error',
  },
];

describe('useFlowListFilters', () => {
  it('returns aggregate counts from flow visibility and status', () => {
    const { result } = renderHook(() => useFlowListFilters(flows));

    expect(result.current.total).toBe(3);
    expect(result.current.publicN).toBe(2);
    expect(result.current.privateN).toBe(1);
    expect(result.current.errorN).toBe(1);
  });

  it('toggles stat filter and narrows list by visibility', () => {
    const { result } = renderHook(() => useFlowListFilters(flows));

    act(() => {
      result.current.toggleStatFilter('private');
    });

    expect(result.current.statFilter).toBe('private');
    expect(result.current.filteredFlows.map((flow) => flow.id)).toEqual(['2']);

    act(() => {
      result.current.toggleStatFilter('private');
    });

    expect(result.current.statFilter).toBeNull();
    expect(result.current.filteredFlows).toHaveLength(3);
  });

  it('filters by trimmed, case-insensitive search across name and description', () => {
    const { result } = renderHook(() => useFlowListFilters(flows));

    act(() => {
      result.current.setSearchQuery('  PAYROLL  ');
    });
    expect(result.current.filteredFlows.map((flow) => flow.id)).toEqual(['2']);

    act(() => {
      result.current.setSearchQuery('failed sync');
    });
    expect(result.current.filteredFlows.map((flow) => flow.id)).toEqual(['3']);
  });

  it('adds active styling class when stat chip key matches current filter', () => {
    const { result } = renderHook(() => useFlowListFilters(flows));

    act(() => {
      result.current.setStatFilter('public');
    });

    expect(result.current.statChipClass('public')).toContain('bg-muted');
    expect(result.current.statChipClass('private')).not.toContain('bg-muted font-medium');
  });

  it('prefers metadata counts when provided', () => {
    const metadata = {
      total_items: 99,
      total_public_flows: 40,
      total_private_flows: 59,
      flows_execution_in_failed_count: 7,
    };
    const { result } = renderHook(() => useFlowListFilters(flows, metadata));
    expect(result.current.total).toBe(99);
    expect(result.current.publicN).toBe(40);
    expect(result.current.privateN).toBe(59);
    expect(result.current.errorN).toBe(7);
  });

  it('filters by public and error stat filters', () => {
    const { result } = renderHook(() => useFlowListFilters(flows));
    act(() => result.current.setStatFilter('public'));
    expect(result.current.filteredFlows.map((f) => f.id)).toEqual(['1', '3']);

    act(() => result.current.setStatFilter('error'));
    expect(result.current.filteredFlows.map((f) => f.id)).toEqual(['3']);
  });

  it('detects failure via last_execution status', () => {
    const failedFlows = [
      { id: 'a', visibility: 'public', status: 'ok', last_execution: { status: 'failed' } },
      { id: 'b', visibility: 'public', status: 'ok' },
    ];
    const { result } = renderHook(() => useFlowListFilters(failedFlows));
    expect(result.current.errorN).toBe(1);
    act(() => result.current.setStatFilter('error'));
    expect(result.current.filteredFlows.map((f) => f.id)).toEqual(['a']);
  });
});
