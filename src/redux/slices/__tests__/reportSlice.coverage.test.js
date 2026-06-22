import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';

// Mock the invoice API service so thunks resolve/reject deterministically.
vi.mock('@/services/invoiceApiService', () => ({
  getDashboardReport: vi.fn(),
  getAgingReport: vi.fn(),
  getReceivablesReport: vi.fn(),
  getRevenueReport: vi.fn(),
  getProjectTotalRevenueReport: vi.fn(),
  getPendingInvoicesReport: vi.fn(),
  getOverdueReport: vi.fn(),
  getPaymentTrendsReport: vi.fn(),
  getMsaExpirationReport: vi.fn(),
  getSowExpirationReport: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import reportReducer, {
  initialReportState,
  clearReports,
  setAgingPagination,
  setAgingPage,
  setAgingPageSize,
  setOverduePagination,
  setOverduePage,
  setOverduePageSize,
  fetchDashboardReport,
  fetchAgingReport,
  fetchReceivablesReport,
  fetchRevenueReport,
  fetchProjectTotalRevenueReport,
  fetchPendingInvoicesReport,
  fetchOverdueReport,
  fetchPaymentTrendsReport,
  fetchMsaExpirationReport,
  fetchSowExpirationReport,
} from '../reportSlice.js';

const makeStore = () =>
  configureStore({
    reducer: { report: reportReducer },
  });

const getReport = (store) => store.getState().report;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('reportSlice - initial state and synchronous reducers', () => {
  it('returns the initial state by default', () => {
    const state = reportReducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialReportState);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.agingPagination).toEqual({ page: 1, limit: 50, total: 0, totalPages: 0 });
    expect(state.overduePagination).toEqual({ page: 1, limit: 50, total: 0, totalPages: 0 });
  });

  it('clearReports resets all report fields to null', () => {
    const populated = {
      ...initialReportState,
      dashboard: { a: 1 },
      aging: { a: 1 },
      receivables: { a: 1 },
      revenue: { a: 1 },
      projectTotalRevenue: { a: 1 },
      pendingInvoicesReport: { a: 1 },
      overdue: { a: 1 },
      paymentTrends: { a: 1 },
      msaExpirationReport: { a: 1 },
      sowExpirationReport: { a: 1 },
    };
    const state = reportReducer(populated, clearReports());
    expect(state.dashboard).toBeNull();
    expect(state.aging).toBeNull();
    expect(state.receivables).toBeNull();
    expect(state.revenue).toBeNull();
    expect(state.projectTotalRevenue).toBeNull();
    expect(state.pendingInvoicesReport).toBeNull();
    expect(state.overdue).toBeNull();
    expect(state.paymentTrends).toBeNull();
    expect(state.msaExpirationReport).toBeNull();
    expect(state.sowExpirationReport).toBeNull();
  });

  it('setAgingPagination merges into agingPagination', () => {
    const state = reportReducer(
      initialReportState,
      setAgingPagination({ total: 120, totalPages: 3 })
    );
    expect(state.agingPagination).toEqual({ page: 1, limit: 50, total: 120, totalPages: 3 });
  });

  it('setAgingPage sets the aging page only', () => {
    const state = reportReducer(initialReportState, setAgingPage(4));
    expect(state.agingPagination.page).toBe(4);
    expect(state.agingPagination.limit).toBe(50);
  });

  it('setAgingPageSize sets limit and resets page to 1', () => {
    const start = {
      ...initialReportState,
      agingPagination: { page: 7, limit: 50, total: 0, totalPages: 0 },
    };
    const state = reportReducer(start, setAgingPageSize(25));
    expect(state.agingPagination.limit).toBe(25);
    expect(state.agingPagination.page).toBe(1);
  });

  it('setOverduePagination merges into overduePagination', () => {
    const state = reportReducer(
      initialReportState,
      setOverduePagination({ total: 9, totalPages: 1 })
    );
    expect(state.overduePagination).toEqual({ page: 1, limit: 50, total: 9, totalPages: 1 });
  });

  it('setOverduePage sets the overdue page only', () => {
    const state = reportReducer(initialReportState, setOverduePage(2));
    expect(state.overduePagination.page).toBe(2);
  });

  it('setOverduePageSize sets limit and resets page to 1', () => {
    const start = {
      ...initialReportState,
      overduePagination: { page: 5, limit: 50, total: 0, totalPages: 0 },
    };
    const state = reportReducer(start, setOverduePageSize(10));
    expect(state.overduePagination.limit).toBe(10);
    expect(state.overduePagination.page).toBe(1);
  });
});

describe('reportSlice - fetchDashboardReport thunk', () => {
  it('accepts a string param (legacy currency) and stores fulfilled data', async () => {
    invoiceApi.getDashboardReport.mockResolvedValue({ data: { total: 100 } });
    const store = makeStore();
    await store.dispatch(fetchDashboardReport('EUR'));
    expect(invoiceApi.getDashboardReport).toHaveBeenCalledWith({ currency: 'EUR' });
    expect(getReport(store).dashboard).toEqual({ total: 100 });
    expect(getReport(store).loading).toBe(false);
  });

  it('passes the default empty object through when called with no params', async () => {
    // With no args the thunk uses params = {}, and since it is an object (not a
    // string) it forwards the object itself as queryParams (not { currency }).
    invoiceApi.getDashboardReport.mockResolvedValue({ data: { total: 1 } });
    const store = makeStore();
    await store.dispatch(fetchDashboardReport());
    expect(invoiceApi.getDashboardReport).toHaveBeenCalledWith({});
    expect(getReport(store).dashboard).toEqual({ total: 1 });
  });

  it('passes through an object param unchanged', async () => {
    invoiceApi.getDashboardReport.mockResolvedValue({ data: { total: 2 } });
    const store = makeStore();
    await store.dispatch(fetchDashboardReport({ currency: 'GBP', range: 'ytd' }));
    expect(invoiceApi.getDashboardReport).toHaveBeenCalledWith({ currency: 'GBP', range: 'ytd' });
  });

  it('sets loading true on pending', () => {
    const state = reportReducer(initialReportState, { type: fetchDashboardReport.pending.type });
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('stores rejection payload from error.response.data', async () => {
    invoiceApi.getDashboardReport.mockRejectedValue({ response: { data: { message: 'boom' } } });
    const store = makeStore();
    await store.dispatch(fetchDashboardReport({ currency: 'USD' }));
    expect(getReport(store).error).toEqual({ message: 'boom' });
    expect(getReport(store).loading).toBe(false);
  });

  it('falls back to error.message when no response data', async () => {
    invoiceApi.getDashboardReport.mockRejectedValue(new Error('network down'));
    const store = makeStore();
    await store.dispatch(fetchDashboardReport({ currency: 'USD' }));
    expect(getReport(store).error).toBe('network down');
  });
});

describe('reportSlice - fetchAgingReport thunk', () => {
  it('stores aging data and merges pagination when provided', async () => {
    invoiceApi.getAgingReport.mockResolvedValue({
      data: [{ id: 1 }],
      pagination: { total: 200, totalPages: 4, page: 2 },
    });
    const store = makeStore();
    await store.dispatch(fetchAgingReport({ page: 2 }));
    expect(invoiceApi.getAgingReport).toHaveBeenCalledWith({ page: 2 });
    expect(getReport(store).aging).toEqual([{ id: 1 }]);
    expect(getReport(store).agingPagination).toEqual({
      page: 2,
      limit: 50,
      total: 200,
      totalPages: 4,
    });
  });

  it('does not modify pagination when none provided', async () => {
    invoiceApi.getAgingReport.mockResolvedValue({ data: [{ id: 9 }] });
    const store = makeStore();
    await store.dispatch(fetchAgingReport({}));
    expect(getReport(store).aging).toEqual([{ id: 9 }]);
    expect(getReport(store).agingPagination).toEqual(initialReportState.agingPagination);
  });

  it('handles rejection with response data', async () => {
    invoiceApi.getAgingReport.mockRejectedValue({ response: { data: 'aging-fail' } });
    const store = makeStore();
    await store.dispatch(fetchAgingReport({}));
    expect(getReport(store).error).toBe('aging-fail');
  });

  it('falls back to error.message when no response data', async () => {
    invoiceApi.getAgingReport.mockRejectedValue(new Error('aging-msg'));
    const store = makeStore();
    await store.dispatch(fetchAgingReport({}));
    expect(getReport(store).error).toBe('aging-msg');
  });
});

describe('reportSlice - fetchReceivablesReport thunk', () => {
  it('stores receivables data on fulfilled', async () => {
    invoiceApi.getReceivablesReport.mockResolvedValue({ data: { amount: 5 } });
    const store = makeStore();
    await store.dispatch(fetchReceivablesReport({ q: 1 }));
    expect(getReport(store).receivables).toEqual({ amount: 5 });
  });

  it('stores error on rejected', async () => {
    invoiceApi.getReceivablesReport.mockRejectedValue(new Error('rcv-fail'));
    const store = makeStore();
    await store.dispatch(fetchReceivablesReport({}));
    expect(getReport(store).error).toBe('rcv-fail');
  });
});

describe('reportSlice - fetchRevenueReport thunk', () => {
  it('stores revenue data on fulfilled', async () => {
    invoiceApi.getRevenueReport.mockResolvedValue({ data: { rev: 10 } });
    const store = makeStore();
    await store.dispatch(fetchRevenueReport({}));
    expect(getReport(store).revenue).toEqual({ rev: 10 });
  });

  it('stores error on rejected', async () => {
    invoiceApi.getRevenueReport.mockRejectedValue(new Error('rev-fail'));
    const store = makeStore();
    await store.dispatch(fetchRevenueReport({}));
    expect(getReport(store).error).toBe('rev-fail');
  });
});

describe('reportSlice - fetchProjectTotalRevenueReport thunk', () => {
  it('stores projectTotalRevenue data on fulfilled', async () => {
    invoiceApi.getProjectTotalRevenueReport.mockResolvedValue({ data: { ptr: 3 } });
    const store = makeStore();
    await store.dispatch(fetchProjectTotalRevenueReport({}));
    expect(getReport(store).projectTotalRevenue).toEqual({ ptr: 3 });
  });

  it('stores error on rejected', async () => {
    invoiceApi.getProjectTotalRevenueReport.mockRejectedValue(new Error('ptr-fail'));
    const store = makeStore();
    await store.dispatch(fetchProjectTotalRevenueReport({}));
    expect(getReport(store).error).toBe('ptr-fail');
  });
});

describe('reportSlice - fetchPendingInvoicesReport thunk', () => {
  it('stores pendingInvoicesReport data on fulfilled', async () => {
    invoiceApi.getPendingInvoicesReport.mockResolvedValue({ data: { pending: 7 } });
    const store = makeStore();
    await store.dispatch(fetchPendingInvoicesReport({}));
    expect(getReport(store).pendingInvoicesReport).toEqual({ pending: 7 });
  });

  it('stores error on rejected', async () => {
    invoiceApi.getPendingInvoicesReport.mockRejectedValue(new Error('pending-fail'));
    const store = makeStore();
    await store.dispatch(fetchPendingInvoicesReport({}));
    expect(getReport(store).error).toBe('pending-fail');
  });
});

describe('reportSlice - fetchOverdueReport thunk', () => {
  it('stores overdue data and merges pagination when provided', async () => {
    invoiceApi.getOverdueReport.mockResolvedValue({
      data: [{ id: 5 }],
      pagination: { total: 30, totalPages: 1, page: 1 },
    });
    const store = makeStore();
    await store.dispatch(fetchOverdueReport({}));
    expect(getReport(store).overdue).toEqual([{ id: 5 }]);
    expect(getReport(store).overduePagination).toEqual({
      page: 1,
      limit: 50,
      total: 30,
      totalPages: 1,
    });
  });

  it('does not modify pagination when none provided', async () => {
    invoiceApi.getOverdueReport.mockResolvedValue({ data: [{ id: 6 }] });
    const store = makeStore();
    await store.dispatch(fetchOverdueReport({}));
    expect(getReport(store).overdue).toEqual([{ id: 6 }]);
    expect(getReport(store).overduePagination).toEqual(initialReportState.overduePagination);
  });

  it('stores error on rejected', async () => {
    invoiceApi.getOverdueReport.mockRejectedValue(new Error('overdue-fail'));
    const store = makeStore();
    await store.dispatch(fetchOverdueReport({}));
    expect(getReport(store).error).toBe('overdue-fail');
  });
});

describe('reportSlice - fetchPaymentTrendsReport thunk', () => {
  it('stores paymentTrends data on fulfilled', async () => {
    invoiceApi.getPaymentTrendsReport.mockResolvedValue({ data: { trend: 'up' } });
    const store = makeStore();
    await store.dispatch(fetchPaymentTrendsReport({}));
    expect(getReport(store).paymentTrends).toEqual({ trend: 'up' });
  });

  it('stores error on rejected', async () => {
    invoiceApi.getPaymentTrendsReport.mockRejectedValue(new Error('trend-fail'));
    const store = makeStore();
    await store.dispatch(fetchPaymentTrendsReport({}));
    expect(getReport(store).error).toBe('trend-fail');
  });
});

describe('reportSlice - fetchMsaExpirationReport thunk', () => {
  it('stores the full payload (not payload.data) on fulfilled', async () => {
    invoiceApi.getMsaExpirationReport.mockResolvedValue({ items: [1, 2] });
    const store = makeStore();
    await store.dispatch(fetchMsaExpirationReport());
    expect(getReport(store).msaExpirationReport).toEqual({ items: [1, 2] });
  });

  it('sets loading true on pending', () => {
    const state = reportReducer(initialReportState, {
      type: fetchMsaExpirationReport.pending.type,
    });
    expect(state.loading).toBe(true);
  });

  it('stores error on rejected', async () => {
    invoiceApi.getMsaExpirationReport.mockRejectedValue(new Error('msa-fail'));
    const store = makeStore();
    await store.dispatch(fetchMsaExpirationReport());
    expect(getReport(store).error).toBe('msa-fail');
  });
});

describe('reportSlice - fetchSowExpirationReport thunk', () => {
  it('stores the full payload on fulfilled', async () => {
    invoiceApi.getSowExpirationReport.mockResolvedValue({ items: ['a'] });
    const store = makeStore();
    await store.dispatch(fetchSowExpirationReport());
    expect(getReport(store).sowExpirationReport).toEqual({ items: ['a'] });
  });

  it('stores error on rejected', async () => {
    invoiceApi.getSowExpirationReport.mockRejectedValue(new Error('sow-fail'));
    const store = makeStore();
    await store.dispatch(fetchSowExpirationReport());
    expect(getReport(store).error).toBe('sow-fail');
  });
});
