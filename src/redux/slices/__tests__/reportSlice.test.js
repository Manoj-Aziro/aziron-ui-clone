import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockApi = vi.hoisted(() => ({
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
vi.mock('@/services/invoiceApiService', () => mockApi);

import reducer, {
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
} from '../reportSlice';

const init = () => reducer(undefined, { type: '@@INIT' });

describe('reportSlice reducers', () => {
  it('initial state', () => {
    const s = init();
    expect(s.dashboard).toBeNull();
    expect(s.agingPagination).toEqual({ page: 1, limit: 50, total: 0, totalPages: 0 });
  });

  it('clearReports nulls all report fields', () => {
    let s = reducer(init(), fetchDashboardReport.fulfilled({ data: { x: 1 } }, '', {}));
    expect(s.dashboard).toEqual({ x: 1 });
    s = reducer(s, clearReports());
    expect(s.dashboard).toBeNull();
    expect(s.aging).toBeNull();
    expect(s.sowExpirationReport).toBeNull();
  });

  it('aging pagination reducers', () => {
    let s = reducer(init(), setAgingPagination({ total: 100 }));
    expect(s.agingPagination.total).toBe(100);
    s = reducer(s, setAgingPage(3));
    expect(s.agingPagination.page).toBe(3);
    s = reducer(s, setAgingPageSize(25));
    expect(s.agingPagination.limit).toBe(25);
    expect(s.agingPagination.page).toBe(1);
  });

  it('overdue pagination reducers', () => {
    let s = reducer(init(), setOverduePagination({ total: 5 }));
    expect(s.overduePagination.total).toBe(5);
    s = reducer(s, setOverduePage(2));
    expect(s.overduePagination.page).toBe(2);
    s = reducer(s, setOverduePageSize(10));
    expect(s.overduePagination.limit).toBe(10);
    expect(s.overduePagination.page).toBe(1);
  });
});

describe('reportSlice extraReducers', () => {
  const cases = [
    [fetchDashboardReport, 'dashboard', { data: { d: 1 } }, true],
    [fetchReceivablesReport, 'receivables', { data: { r: 1 } }, true],
    [fetchRevenueReport, 'revenue', { data: { v: 1 } }, true],
    [fetchProjectTotalRevenueReport, 'projectTotalRevenue', { data: { p: 1 } }, true],
    [fetchPendingInvoicesReport, 'pendingInvoicesReport', { data: { pi: 1 } }, true],
    [fetchPaymentTrendsReport, 'paymentTrends', { data: { pt: 1 } }, true],
    [fetchMsaExpirationReport, 'msaExpirationReport', { m: 1 }, false],
    [fetchSowExpirationReport, 'sowExpirationReport', { sw: 1 }, false],
  ];

  it.each(cases)('%# handles pending/fulfilled/rejected', (thunk, key, payload, usesData) => {
    let s = reducer(init(), thunk.pending('', {}));
    expect(s.loading).toBe(true);
    expect(s.error).toBeNull();

    s = reducer(s, thunk.fulfilled(payload, '', {}));
    expect(s.loading).toBe(false);
    expect(s[key]).toEqual(usesData ? payload.data : payload);

    s = reducer(s, thunk.rejected(null, '', {}, 'err'));
    expect(s.loading).toBe(false);
    expect(s.error).toBe('err');
  });

  it('fetchAgingReport updates pagination when provided and skips when absent', () => {
    let s = reducer(init(), fetchAgingReport.pending('', {}));
    expect(s.loading).toBe(true);

    s = reducer(
      s,
      fetchAgingReport.fulfilled({ data: { a: 1 }, pagination: { total: 7 } }, '', {})
    );
    expect(s.aging).toEqual({ a: 1 });
    expect(s.agingPagination.total).toBe(7);

    // no pagination key -> unchanged
    s = reducer(s, fetchAgingReport.fulfilled({ data: { a: 2 } }, '', {}));
    expect(s.agingPagination.total).toBe(7);

    s = reducer(s, fetchAgingReport.rejected(null, '', {}, 'e'));
    expect(s.error).toBe('e');
  });

  it('fetchOverdueReport updates pagination when provided', () => {
    let s = reducer(init(), fetchOverdueReport.pending('', {}));
    expect(s.loading).toBe(true);
    s = reducer(
      s,
      fetchOverdueReport.fulfilled({ data: { o: 1 }, pagination: { total: 3 } }, '', {})
    );
    expect(s.overdue).toEqual({ o: 1 });
    expect(s.overduePagination.total).toBe(3);
    s = reducer(s, fetchOverdueReport.fulfilled({ data: { o: 2 } }, '', {}));
    expect(s.overduePagination.total).toBe(3);
    s = reducer(s, fetchOverdueReport.rejected(null, '', {}, 'eo'));
    expect(s.error).toBe('eo');
  });
});

describe('reportSlice thunks (async bodies)', () => {
  beforeEach(() => vi.clearAllMocks());

  const run = (thunk, arg) => thunk(arg)(vi.fn(), () => ({}), undefined);

  it('fetchDashboardReport supports string param', async () => {
    mockApi.getDashboardReport.mockResolvedValue({ data: { ok: true } });
    const res = await run(fetchDashboardReport, 'EUR');
    expect(mockApi.getDashboardReport).toHaveBeenCalledWith({ currency: 'EUR' });
    expect(res.payload).toEqual({ data: { ok: true } });
  });

  it('fetchDashboardReport supports object param + default currency', async () => {
    mockApi.getDashboardReport.mockResolvedValue({ data: {} });
    await run(fetchDashboardReport, { year: 2024 });
    expect(mockApi.getDashboardReport).toHaveBeenCalledWith({ year: 2024 });
  });

  it('fetchDashboardReport no-arg defaults', async () => {
    mockApi.getDashboardReport.mockResolvedValue({ data: {} });
    await run(fetchDashboardReport, undefined);
    expect(mockApi.getDashboardReport).toHaveBeenCalled();
  });

  it('fetchDashboardReport rejects with response data', async () => {
    mockApi.getDashboardReport.mockRejectedValue({ response: { data: 'bad' } });
    const res = await run(fetchDashboardReport, {});
    expect(res.payload).toBe('bad');
  });

  it('fetchDashboardReport rejects with message fallback', async () => {
    mockApi.getDashboardReport.mockRejectedValue(new Error('boom'));
    const res = await run(fetchDashboardReport, {});
    expect(res.payload).toBe('boom');
  });

  const simple = [
    ['getAgingReport', fetchAgingReport],
    ['getReceivablesReport', fetchReceivablesReport],
    ['getRevenueReport', fetchRevenueReport],
    ['getProjectTotalRevenueReport', fetchProjectTotalRevenueReport],
    ['getPendingInvoicesReport', fetchPendingInvoicesReport],
    ['getOverdueReport', fetchOverdueReport],
    ['getPaymentTrendsReport', fetchPaymentTrendsReport],
  ];

  it.each(simple)('%s thunk resolves and rejects (both error shapes)', async (svc, thunk) => {
    mockApi[svc].mockResolvedValue({ data: { ok: 1 } });
    const ok = await run(thunk, { p: 1 });
    expect(ok.payload).toEqual({ data: { ok: 1 } });

    mockApi[svc].mockRejectedValue({ response: { data: 'e1' } });
    const bad = await run(thunk, { p: 1 });
    expect(bad.payload).toBe('e1');

    // error.message fallback branch (no response.data)
    mockApi[svc].mockRejectedValue(new Error('msg-fallback'));
    const fallback = await run(thunk, { p: 1 });
    expect(fallback.payload).toBe('msg-fallback');
  });

  it('msa expiration thunk resolves, rejects both ways', async () => {
    mockApi.getMsaExpirationReport.mockResolvedValue({ list: [] });
    const m = await run(fetchMsaExpirationReport, undefined);
    expect(m.payload).toEqual({ list: [] });

    mockApi.getMsaExpirationReport.mockRejectedValue({ response: { data: 'msa-resp' } });
    const r = await run(fetchMsaExpirationReport, undefined);
    expect(r.payload).toBe('msa-resp');

    mockApi.getMsaExpirationReport.mockRejectedValue(new Error('msa-msg'));
    const f = await run(fetchMsaExpirationReport, undefined);
    expect(f.payload).toBe('msa-msg');
  });

  it('sow expiration thunk resolves, rejects both ways', async () => {
    mockApi.getSowExpirationReport.mockResolvedValue({ list: [1] });
    const s = await run(fetchSowExpirationReport, undefined);
    expect(s.payload).toEqual({ list: [1] });

    mockApi.getSowExpirationReport.mockRejectedValue({ response: { data: 'sow-resp' } });
    const r = await run(fetchSowExpirationReport, undefined);
    expect(r.payload).toBe('sow-resp');

    mockApi.getSowExpirationReport.mockRejectedValue(new Error('sow-msg'));
    const f = await run(fetchSowExpirationReport, undefined);
    expect(f.payload).toBe('sow-msg');
  });
});
