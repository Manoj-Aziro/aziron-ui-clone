import { describe, expect, it, vi, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';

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
  getProjects: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import reportReducer, {
  fetchDashboardReport,
  fetchMsaExpirationReport,
  fetchSowExpirationReport,
} from '../reportSlice';
import projectReducer, { fetchAllProjects } from '../projectSlice';

describe('report/project async thunk behaviors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchDashboardReport supports both string and object params', async () => {
    invoiceApi.getDashboardReport.mockResolvedValueOnce({ data: { ok: 1 } });
    invoiceApi.getDashboardReport.mockResolvedValueOnce({ data: { ok: 2 } });

    const store = configureStore({
      reducer: {
        report: reportReducer,
      },
    });

    const a1 = await store.dispatch(fetchDashboardReport('EUR'));
    const a2 = await store.dispatch(fetchDashboardReport({ currency: 'INR', page: 2 }));

    expect(a1.type).toBe('report/fetchDashboard/fulfilled');
    expect(a2.type).toBe('report/fetchDashboard/fulfilled');
    expect(invoiceApi.getDashboardReport).toHaveBeenNthCalledWith(1, { currency: 'EUR' });
    expect(invoiceApi.getDashboardReport).toHaveBeenNthCalledWith(2, {
      currency: 'INR',
      page: 2,
    });
  });

  it('fetchDashboardReport rejects with response data fallback', async () => {
    invoiceApi.getDashboardReport.mockRejectedValue({
      response: {
        data: { message: 'dashboard failed' },
      },
    });

    const store = configureStore({
      reducer: {
        report: reportReducer,
      },
    });

    const action = await store.dispatch(fetchDashboardReport({ currency: 'USD' }));

    expect(action.type).toBe('report/fetchDashboard/rejected');
    expect(action.payload).toEqual({ message: 'dashboard failed' });
  });

  it('fetchMsaExpirationReport and fetchSowExpirationReport handle success and reject', async () => {
    invoiceApi.getMsaExpirationReport.mockResolvedValue({ rows: [1] });
    invoiceApi.getSowExpirationReport.mockRejectedValue(new Error('sow unavailable'));

    const store = configureStore({
      reducer: {
        report: reportReducer,
      },
    });

    const msa = await store.dispatch(fetchMsaExpirationReport());
    const sow = await store.dispatch(fetchSowExpirationReport());

    expect(msa.type).toBe('report/fetchMsaExpiration/fulfilled');
    expect(msa.payload).toEqual({ rows: [1] });
    expect(sow.type).toBe('report/fetchSowExpiration/rejected');
    expect(sow.payload).toBe('sow unavailable');
  });

  it('fetchAllProjects condition skips duplicate loading after allProjects are present', async () => {
    invoiceApi.getProjects.mockResolvedValue({ data: [{ id: 'p-1' }] });

    const store = configureStore({
      reducer: {
        project: projectReducer,
      },
    });

    const first = await store.dispatch(fetchAllProjects());
    const second = await store.dispatch(fetchAllProjects());

    expect(first.type).toBe('project/fetchAllProjects/fulfilled');
    expect(invoiceApi.getProjects).toHaveBeenCalledTimes(1);

    // createAsyncThunk marks condition skip as rejected with condition=true
    expect(second.type).toBe('project/fetchAllProjects/rejected');
    expect(second.meta.condition).toBe(true);
  });

  it('fetchAllProjects stores reject payload from response data', async () => {
    invoiceApi.getProjects.mockRejectedValue({
      response: { data: { message: 'cannot load projects' } },
    });

    const store = configureStore({
      reducer: {
        project: projectReducer,
      },
    });

    const action = await store.dispatch(fetchAllProjects());

    expect(action.type).toBe('project/fetchAllProjects/rejected');
    expect(action.payload).toEqual({ message: 'cannot load projects' });
  });
});
