import { describe, expect, it } from 'vitest';

import creditNoteReducer, {
  clearCreditNotes,
  createCreditNote,
  deleteCreditNote,
  fetchCreditNotesByInvoice,
  initialCreditNoteState,
  updateCreditNote,
} from '../creditNoteSlice';
import currencyReducer, {
  clearCurrentRate,
  createCurrencyRate,
  fetchCurrencyRate,
  fetchCurrencyRates,
  setCurrentRate,
  updateCurrencyRate,
} from '../currencySlice';
import customerReducer, {
  clearCurrentCustomer,
  createCustomer,
  deleteCustomer,
  fetchAllCustomers,
  fetchCustomer,
  fetchCustomers,
  setCurrentCustomer,
  updateCustomer,
} from '../customerSlice';
import paymentReducer, {
  allocatePayment,
  clearCurrentPayment,
  deletePayment,
  fetchAdvancePayments,
  fetchPayment,
  fetchPayments,
  recordPayment,
  reversePayment,
  setCurrentPayment,
  setPageSize,
  updatePayment,
} from '../paymentSlice';
import projectReducer, {
  clearCurrentProject,
  createProject,
  deleteProject,
  fetchAllProjects,
  fetchProject,
  fetchProjects,
  setCurrentProject,
  updateProject,
} from '../projectSlice';
import reportReducer, {
  clearReports,
  fetchAgingReport,
  fetchDashboardReport,
  fetchOverdueReport,
  fetchPaymentTrendsReport,
  fetchProjectTotalRevenueReport,
  fetchReceivablesReport,
  fetchRevenueReport,
  setAgingPageSize,
  setOverduePageSize,
} from '../reportSlice';

describe('invoice support slices', () => {
  it('creditNoteSlice handles list fetch/create/update/delete and clear', () => {
    let state = creditNoteReducer(undefined, fetchCreditNotesByInvoice.pending('', 'inv-1'));
    expect(state.loading).toBe(true);

    state = creditNoteReducer(
      state,
      fetchCreditNotesByInvoice.fulfilled(
        { data: [{ id: 'c1' }], pagination: { page: 2 } },
        '',
        'inv-1'
      )
    );
    expect(state.loading).toBe(false);
    expect(state.creditNotes).toEqual([{ id: 'c1' }]);
    expect(state.pagination.page).toBe(2);

    state = creditNoteReducer(state, createCreditNote.fulfilled({ data: { id: 'c2' } }, '', {}));
    expect(state.creditNotes[0].id).toBe('c2');

    state = creditNoteReducer(
      state,
      updateCreditNote.fulfilled({ data: { id: 'c1', status: 'ok' } }, '', {})
    );
    expect(state.creditNotes.find((c) => c.id === 'c1').status).toBe('ok');

    state = creditNoteReducer(state, deleteCreditNote.fulfilled('c1', '', 'c1'));
    expect(state.creditNotes.find((c) => c.id === 'c1').status).toBe('cancelled');

    state = creditNoteReducer(state, clearCreditNotes());
    expect(state.creditNotes).toEqual([]);
    expect(state.error).toBeNull();

    state = creditNoteReducer(state, fetchCreditNotesByInvoice.rejected(null, '', 'inv', 'err'));
    expect(state.error).toBe('err');
    expect(initialCreditNoteState.creditNotes).toEqual([]);
  });

  it('currencySlice handles current rate and update fallback by action.meta.arg.id', () => {
    let state = currencyReducer(undefined, setCurrentRate({ id: 'r1' }));
    expect(state.currentRate).toEqual({ id: 'r1' });

    state = currencyReducer(state, clearCurrentRate());
    expect(state.currentRate).toBeNull();

    state = currencyReducer(state, fetchCurrencyRates.pending('', {}));
    expect(state.loading).toBe(true);

    state = currencyReducer(state, fetchCurrencyRates.fulfilled({ data: [{ id: 'x' }] }, '', {}));
    expect(state.rates).toEqual([{ id: 'x' }]);

    state = currencyReducer(state, fetchCurrencyRate.fulfilled({ data: { id: 'x' } }, '', {}));
    expect(state.currentRate).toEqual({ id: 'x' });

    state = currencyReducer(state, createCurrencyRate.fulfilled({ data: { id: 'y' } }, '', {}));
    expect(state.rates.map((r) => r.id)).toContain('y');

    state = currencyReducer(
      state,
      updateCurrencyRate.fulfilled(
        { data: { value: 2 } },
        '',
        { id: 'y', data: { value: 2 } },
        { arg: { id: 'y', data: { value: 2 } } }
      )
    );
    expect(state.rates.find((r) => r.id === 'y').value).toBe(2);
  });

  it('customerSlice handles fetchAll/create/update/delete and reducer actions', () => {
    let state = customerReducer(undefined, setCurrentCustomer({ id: 'u1' }));
    expect(state.currentCustomer).toEqual({ id: 'u1' });

    state = customerReducer(state, clearCurrentCustomer());
    expect(state.currentCustomer).toBeNull();

    state = customerReducer(state, fetchCustomers.pending('', {}));
    expect(state.loading).toBe(true);

    state = customerReducer(
      state,
      fetchCustomers.fulfilled({ data: [{ id: 'c1' }], pagination: { page: 3 } }, '', {})
    );
    expect(state.customers).toEqual([{ id: 'c1' }]);
    expect(state.pagination.page).toBe(3);

    state = customerReducer(state, fetchCustomer.fulfilled({ data: { id: 'c1' } }, '', 'c1'));
    expect(state.currentCustomer).toEqual({ id: 'c1' });

    state = customerReducer(state, fetchAllCustomers.pending('', undefined));
    expect(state.allCustomersLoading).toBe(true);

    state = customerReducer(
      state,
      fetchAllCustomers.fulfilled({ data: [{ id: 'c2' }] }, '', undefined)
    );
    expect(state.allCustomers).toEqual([{ id: 'c2' }]);

    state = customerReducer(state, createCustomer.fulfilled({ data: { id: 'c3' } }, '', {}));
    expect(state.customers.some((c) => c.id === 'c3')).toBe(true);

    state = customerReducer(
      state,
      updateCustomer.fulfilled({ data: { id: 'c3', name: 'N' } }, '', {})
    );
    expect(state.customers.find((c) => c.id === 'c3').name).toBe('N');

    state = customerReducer(state, deleteCustomer.fulfilled('c3', '', 'c3'));
    expect(state.customers.some((c) => c.id === 'c3')).toBe(false);
  });

  it('paymentSlice handles page size reset and async reducers', () => {
    let state = paymentReducer(undefined, setCurrentPayment({ id: 'p1' }));
    expect(state.currentPayment).toEqual({ id: 'p1' });

    state = paymentReducer(state, clearCurrentPayment());
    expect(state.currentPayment).toBeNull();

    state = paymentReducer(state, setPageSize(100));
    expect(state.pagination.limit).toBe(100);
    expect(state.pagination.page).toBe(1);

    state = paymentReducer(state, fetchPayments.fulfilled({ data: [{ id: 'p1' }] }, '', {}));
    expect(state.payments).toEqual([{ id: 'p1' }]);

    state = paymentReducer(state, fetchPayment.fulfilled({ data: { id: 'p1' } }, '', 'p1'));
    expect(state.currentPayment).toEqual({ id: 'p1' });

    state = paymentReducer(state, recordPayment.fulfilled({ data: { id: 'p2' } }, '', {}));
    expect(state.payments[0].id).toBe('p2');

    state = paymentReducer(
      state,
      updatePayment.fulfilled({ data: { id: 'p2', amount: 10 } }, '', {})
    );
    expect(state.payments.find((p) => p.id === 'p2').amount).toBe(10);

    state = paymentReducer(
      state,
      allocatePayment.fulfilled({ data: { id: 'p2', allocated: true } }, '', {})
    );
    expect(state.currentPayment.allocated).toBe(true);

    state = paymentReducer(
      state,
      reversePayment.fulfilled({ data: { id: 'p2', reversed: true } }, '', {})
    );
    expect(state.currentPayment.reversed).toBe(true);

    state = paymentReducer(
      state,
      fetchAdvancePayments.fulfilled({ data: [{ id: 'a1' }] }, '', 'cust')
    );
    expect(state.advancePayments).toEqual([{ id: 'a1' }]);

    state = paymentReducer(state, deletePayment.fulfilled('p2', '', 'p2'));
    expect(state.payments.some((p) => p.id === 'p2')).toBe(false);
  });

  it('projectSlice handles list/current/all and CRUD reducers', () => {
    let state = projectReducer(undefined, setCurrentProject({ id: 'pr1' }));
    expect(state.currentProject).toEqual({ id: 'pr1' });

    state = projectReducer(state, clearCurrentProject());
    expect(state.currentProject).toBeNull();

    state = projectReducer(
      state,
      fetchProjects.fulfilled({ data: [{ id: 'pr1' }], pagination: { total: 22 } }, '', {})
    );
    expect(state.projects).toEqual([{ id: 'pr1' }]);
    expect(state.pagination.total).toBe(22);

    state = projectReducer(state, fetchProject.fulfilled({ data: { id: 'pr1' } }, '', 'pr1'));
    expect(state.currentProject).toEqual({ id: 'pr1' });

    state = projectReducer(
      state,
      fetchAllProjects.fulfilled({ data: [{ id: 'pr2' }] }, '', undefined)
    );
    expect(state.allProjects).toEqual([{ id: 'pr2' }]);

    state = projectReducer(state, createProject.fulfilled({ data: { id: 'pr3' } }, '', {}));
    expect(state.projects.some((p) => p.id === 'pr3')).toBe(true);

    state = projectReducer(state, updateProject.fulfilled({ data: { id: 'pr3', x: 1 } }, '', {}));
    expect(state.projects.find((p) => p.id === 'pr3').x).toBe(1);

    state = projectReducer(state, deleteProject.fulfilled('pr3', '', 'pr3'));
    expect(state.projects.some((p) => p.id === 'pr3')).toBe(false);
  });

  it('reportSlice handles clear, pagination reducers and fulfilled report payloads', () => {
    let state = reportReducer(undefined, fetchDashboardReport.pending('', {}));
    expect(state.loading).toBe(true);

    state = reportReducer(state, fetchDashboardReport.fulfilled({ data: { cards: 1 } }, '', {}));
    expect(state.dashboard).toEqual({ cards: 1 });

    state = reportReducer(
      state,
      fetchAgingReport.fulfilled({ data: { rows: [] }, pagination: { page: 4 } }, '', {})
    );
    expect(state.aging).toEqual({ rows: [] });
    expect(state.agingPagination.page).toBe(4);

    state = reportReducer(state, fetchReceivablesReport.fulfilled({ data: { value: 3 } }, '', {}));
    expect(state.receivables).toEqual({ value: 3 });

    state = reportReducer(state, fetchRevenueReport.fulfilled({ data: { month: 1 } }, '', {}));
    expect(state.revenue).toEqual({ month: 1 });

    state = reportReducer(
      state,
      fetchProjectTotalRevenueReport.fulfilled({ data: { total: 100 } }, '', {})
    );
    expect(state.projectTotalRevenue).toEqual({ total: 100 });

    state = reportReducer(
      state,
      fetchOverdueReport.fulfilled({ data: { list: [] }, pagination: { totalPages: 9 } }, '', {})
    );
    expect(state.overdue).toEqual({ list: [] });
    expect(state.overduePagination.totalPages).toBe(9);

    state = reportReducer(
      state,
      fetchPaymentTrendsReport.fulfilled({ data: { trend: [1] } }, '', {})
    );
    expect(state.paymentTrends).toEqual({ trend: [1] });

    state = reportReducer(state, setAgingPageSize(15));
    state = reportReducer(state, setOverduePageSize(25));
    expect(state.agingPagination.limit).toBe(15);
    expect(state.overduePagination.limit).toBe(25);

    state = reportReducer(state, clearReports());
    expect(state.dashboard).toBeNull();
    expect(state.paymentTrends).toBeNull();
  });
});
