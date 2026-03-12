import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useCrudDialogState } from '../useCrudDialogState';
import { useFilterState } from '../useFilterState';

describe('invoice state hooks', () => {
  it('tracks CRUD dialog state transitions', () => {
    const { result } = renderHook(() => useCrudDialogState());
    const record = { id: '1', name: 'Acme' };

    act(() => {
      result.current.openCreate();
    });
    expect(result.current.isDialogOpen).toBe(true);
    expect(result.current.isEditMode).toBe(false);
    expect(result.current.selectedItem).toBeNull();

    act(() => {
      result.current.openEdit(record);
    });
    expect(result.current.isEditMode).toBe(true);
    expect(result.current.selectedItem).toEqual(record);

    act(() => {
      result.current.openDelete(record);
    });
    expect(result.current.deleteDialogOpen).toBe(true);
    expect(result.current.itemToDelete).toEqual(record);
  });

  it('updates and resets filter state', () => {
    const initialFilters = { status: '', customer_id: '' };
    const { result } = renderHook(() => useFilterState(initialFilters));

    act(() => {
      result.current.setFilter('status', 'draft');
    });
    expect(result.current.filters).toEqual({ status: 'draft', customer_id: '' });

    act(() => {
      result.current.replaceFilters({ status: 'paid', customer_id: '2' });
    });
    expect(result.current.filters).toEqual({ status: 'paid', customer_id: '2' });

    act(() => {
      result.current.resetFilters();
    });
    expect(result.current.filters).toEqual(initialFilters);
  });
});
