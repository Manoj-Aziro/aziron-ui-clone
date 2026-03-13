import { describe, expect, it } from 'vitest';

import {
  mergePagination,
  setPaginationReducer,
  setPageReducer,
  setPageSizeReducer,
} from './pagination';

describe('pagination helpers', () => {
  it('merges pagination objects', () => {
    expect(mergePagination({ page: 1, limit: 25 }, { total: 100 })).toEqual({
      page: 1,
      limit: 25,
      total: 100,
    });
  });

  it('updates pagination state', () => {
    const state = {
      pagination: { page: 1, limit: 25, total: 0 },
      overduePagination: { page: 2, limit: 50, total: 10 },
    };

    setPaginationReducer(state, { payload: { total: 25 } });
    expect(state.pagination).toEqual({ page: 1, limit: 25, total: 25 });

    setPaginationReducer(state, { payload: { limit: 100 } }, 'overduePagination');
    expect(state.overduePagination).toEqual({ page: 2, limit: 100, total: 10 });
  });

  it('updates page and resets page on page-size change', () => {
    const state = {
      pagination: { page: 3, limit: 25 },
    };

    setPageReducer(state, { payload: 5 });
    expect(state.pagination.page).toBe(5);

    setPageSizeReducer(state, { payload: 100 });
    expect(state.pagination).toEqual({ page: 1, limit: 100 });
  });
});
