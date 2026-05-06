import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchOverdueReport: vi.fn((params) => ({ type: 'report/fetchOverdue', payload: params })),
  fetchCustomers: vi.fn(() => ({ type: 'customer/fetch' })),
  navigate: vi.fn(),
  state: {
    report: {
      overdue: null,
      loading: false,
      overduePagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
    },
    customer: {
      customers: [{ id: 'c1', name: 'Acme' }],
    },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, fb) => fb ?? k }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchOverdueReport: (...args) => mocks.fetchOverdueReport(...args),
  setOverduePagination: vi.fn((payload) => ({ type: 'report/setOverduePagination', payload })),
  setOverduePage: vi.fn((payload) => ({ type: 'report/setOverduePage', payload })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomers: (...args) => mocks.fetchCustomers(...args),
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options }) => (
    <select
      data-testid="customer-filter"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: () => <div data-testid="pagination" />,
}));

import OverdueInvoices from '../OverdueInvoices';

describe('OverdueInvoices', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.fetchOverdueReport.mockClear();
    mocks.fetchCustomers.mockClear();
    mocks.navigate.mockClear();
  });

  it('renders as-on-date filter and sends as_on_date on apply', () => {
    render(<OverdueInvoices />);

    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(1);

    fireEvent.change(dateInputs[0], { target: { value: '2026-03-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'overdue.applyFilters' }));

    expect(mocks.fetchOverdueReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        as_on_date: '2026-03-31',
        page: 1,
        limit: 50,
      })
    );
  });
});
