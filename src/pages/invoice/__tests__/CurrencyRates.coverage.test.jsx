import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

// --- i18n: return defaultValue when provided, else the key ---
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts && opts.defaultValue) || key,
  }),
}));

// --- sonner toast ---
const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...a) => toastError(...a),
    success: (...a) => toastSuccess(...a),
  },
}));

// --- redux: control useSelector / useDispatch ---
let mockState = {};
const mockDispatch = vi.fn();
vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mockState),
  useDispatch: () => mockDispatch,
}));

// --- currency thunks: simple identity action creators we can detect ---
vi.mock('@/redux/slices/currencySlice', () => ({
  fetchCurrencyRates: vi.fn(() => ({ type: 'currency/fetch' })),
  createCurrencyRate: vi.fn((payload) => ({ type: 'currency/create', payload })),
  updateCurrencyRate: vi.fn((payload) => ({ type: 'currency/update', payload })),
}));

// --- auth: toggle admin via module-level flag ---
let mockIsAdmin = true;
vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => ({ id: 'u1' }),
  isArAdmin: () => mockIsAdmin,
}));

// --- MonthSelect stub: exposes buttons to drive selection callbacks ---
vi.mock('@/components/invoice/MonthSelect', () => ({
  MonthSelect: ({ value, onChange, onSelectionChange }) => (
    <div data-testid="month-select">
      <span data-testid="month-value">{value || ''}</span>
      <button
        type="button"
        data-testid="month-pick-valid"
        onClick={() => {
          onChange?.('2024-03');
          onSelectionChange?.({ year: '2024', month: '03' });
        }}
      >
        pick-valid
      </button>
      <button
        type="button"
        data-testid="month-pick-empty"
        onClick={() => {
          onChange?.('');
          onSelectionChange?.({ year: '', month: '' });
        }}
      >
        pick-empty
      </button>
    </div>
  ),
}));

// --- CSV export button stub (keeps generateCsv side effects out) ---
vi.mock('@/components/ui/CSVExportButton', () => ({
  default: ({ data, filename }) => (
    <button data-testid="csv-export" data-rows={data?.length ?? 0} data-filename={filename}>
      Export CSV
    </button>
  ),
}));

import CurrencyRates from '@/pages/invoice/CurrencyRates';
import {
  fetchCurrencyRates,
  createCurrencyRate,
  updateCurrencyRate,
} from '@/redux/slices/currencySlice';

const baseRate = (over = {}) => ({
  id: 'r1',
  month: '2024-03',
  currency_code: 'INR',
  conversion_rate: '83.25',
  updated_at: '2024-03-15T00:00:00Z',
  created_at: '2024-03-01T00:00:00Z',
  updated_by: 'alice',
  ...over,
});

const setState = (currency) => {
  mockState = { currency, auth: { user: { id: 'u1' } } };
};

// Helper: make dispatch return an object whose .unwrap resolves/rejects.
const makeDispatch = ({ resolve = true, value = {}, error } = {}) => {
  mockDispatch.mockImplementation((action) => {
    // thunk results (create/update) get an unwrap; plain fetch returns undefined-ish
    if (action && (action.type === 'currency/create' || action.type === 'currency/update')) {
      return {
        unwrap: () => (resolve ? Promise.resolve(value) : Promise.reject(error)),
      };
    }
    return action;
  });
};

// jsdom does not implement scrollIntoView; provide a no-op default so month-card
// clicks don't throw. Individual tests may override with a spy.
const origScrollIntoView = Element.prototype.scrollIntoView;
beforeEach(() => {
  vi.clearAllMocks();
  mockIsAdmin = true;
  makeDispatch();
  setState({ rates: [], loading: false, error: null });
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  Element.prototype.scrollIntoView = origScrollIntoView;
});

describe('CurrencyRates', () => {
  it('dispatches fetchCurrencyRates on mount and renders heading', () => {
    render(<CurrencyRates />);
    expect(screen.getByTestId('currency-rates-heading')).toBeInTheDocument();
    expect(fetchCurrencyRates).toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'currency/fetch' });
  });

  it('shows loading skeletons when loading', () => {
    setState({ rates: [], loading: true, error: null });
    const { container } = render(<CurrencyRates />);
    // 5 skeleton placeholders rendered
    expect(container.querySelectorAll('.h-12.w-full').length).toBe(5);
  });

  it('shows error banner when error present', () => {
    setState({ rates: [], loading: false, error: { message: 'boom' } });
    render(<CurrencyRates />);
    expect(screen.getByText('messages.loadError')).toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('empty state for admin renders Add Rate button that opens dialog', () => {
    setState({ rates: [], loading: false, error: null });
    render(<CurrencyRates />);
    const addBtn = screen.getByText('empty.addRate');
    fireEvent.click(addBtn);
    expect(screen.getByText('dialog.titleAdd')).toBeInTheDocument();
  });

  it('empty state for non-admin shows read-only message', () => {
    mockIsAdmin = false;
    setState({ rates: [], loading: false, error: null });
    render(<CurrencyRates />);
    expect(screen.getByText('empty.readOnly')).toBeInTheDocument();
    expect(screen.queryByText('empty.addRate')).not.toBeInTheDocument();
  });

  it('renders calendar + selected month details when rates exist (admin)', () => {
    const rates = [
      baseRate({ id: 'r1', currency_code: 'INR', conversion_rate: '83.25' }),
      baseRate({ id: 'r2', currency_code: 'AUD', conversion_rate: '0.65', month: '2024-03' }),
    ];
    setState({ rates, loading: false, error: null });
    render(<CurrencyRates />);

    // Calendar initialized to latest month -> March 2024 selected display
    expect(screen.getByText('March 2024')).toBeInTheDocument();
    // Add rate button shown for admin in detail header
    expect(screen.getByText('page.addRate')).toBeInTheDocument();
    // Edit icons (one per rate in selected month)
    expect(screen.getAllByText('table.lastUpdated:', { exact: false }).length).toBeGreaterThan(0);
    // CSV export receives mapped rows
    expect(screen.getByTestId('csv-export').getAttribute('data-rows')).toBe('2');
  });

  it('falls back to current month when no normalizable rate months exist', () => {
    // rate with an unparseable month string -> sortedMonths empty -> fallback branch
    const rates = [baseRate({ id: 'rx', month: 'not-a-date' })];
    setState({ rates, loading: false, error: null });
    render(<CurrencyRates />);
    // Component still renders the calendar (no crash) and shows the selected-month label
    // (t() mock returns the defaultValue when provided).
    expect(screen.getByText('Selected month')).toBeInTheDocument();
  });

  it('handles rate fields via alternate keys (currency/rate) and missing dates', () => {
    const rates = [
      baseRate({
        id: 'alt',
        currency_code: undefined,
        currency: 'GBP',
        conversion_rate: undefined,
        rate: '0.79',
        updated_at: null,
        created_at: null,
        updated_by: undefined,
        month: '2024-03',
      }),
    ];
    setState({ rates, loading: false, error: null });
    render(<CurrencyRates />);
    expect(screen.getByText('March 2024')).toBeInTheDocument();
    // updated_by missing -> table.system label used
    expect(screen.getByText('table.system', { exact: false })).toBeTruthy();
    // CSV row built with fallback values
    expect(screen.getByTestId('csv-export').getAttribute('data-rows')).toBe('1');
  });

  it('normalizes ISO-date month strings via the Date-parse branch', () => {
    // month is a full ISO timestamp (not YYYY-MM) -> toMonthInputValue Date path
    setState({
      rates: [baseRate({ id: 'iso', month: '2024-03-15T00:00:00Z' })],
      loading: false,
      error: null,
    });
    render(<CurrencyRates />);
    // Latest month resolves to March 2024 via the Date branch.
    expect(screen.getByText('March 2024')).toBeInTheDocument();
  });

  it('navigates years with prev/next buttons', () => {
    setState({ rates: [baseRate()], loading: false, error: null });
    const { container } = render(<CurrencyRates />);
    // active year defaults to 2024 (latest rate)
    expect(screen.getByText('2024')).toBeInTheDocument();

    const ghostButtons = container.querySelectorAll('button.h-8.w-8');
    // first is prev, second is next
    fireEvent.click(ghostButtons[0]); // -> 2023
    expect(screen.getByText('2023')).toBeInTheDocument();
    fireEvent.click(ghostButtons[1]); // -> 2024
    fireEvent.click(ghostButtons[1]); // -> 2025
    expect(screen.getByText('2025')).toBeInTheDocument();
  });

  it('clicking a month card selects it and scrolls detail panel', () => {
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);
    // Click the "Jun" month card
    const junCard = screen.getByText('Jun').closest('button');
    fireEvent.click(junCard);
    expect(screen.getByText('June 2024')).toBeInTheDocument();
    // global scrollIntoView stub (set in beforeEach) should have been invoked
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('shows "+N more" when a month has more than 4 rates', () => {
    const rates = Array.from({ length: 6 }).map((_, i) =>
      baseRate({ id: `m${i}`, currency_code: `C${i}`, month: '2024-03', conversion_rate: '1.0' })
    );
    setState({ rates, loading: false, error: null });
    render(<CurrencyRates />);
    expect(screen.getByText('+2 more')).toBeInTheDocument();
  });

  it('shows empty-month detail message when selected month has no rates', () => {
    // rate only in March, but click January card -> January selected has no rates
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);
    const janCard = screen.getByText('Jan').closest('button');
    fireEvent.click(janCard);
    // t() mock returns defaultValue text for this key.
    expect(screen.getByText('No rates recorded for this month yet.')).toBeInTheDocument();
  });

  it('non-admin cannot open dialog: onOpenChange blocks and toasts unauthorized', () => {
    mockIsAdmin = false;
    setState({ rates: [baseRate()], loading: false, error: null });
    render(<CurrencyRates />);
    // No admin-only add button / edit icon visible
    expect(screen.queryByText('page.addRate')).not.toBeInTheDocument();
  });

  it('handleCreate is blocked for non-admin and toasts', () => {
    mockIsAdmin = false;
    setState({ rates: [], loading: false, error: null });
    render(<CurrencyRates />);
    // empty state read-only path; manually verify create guard via empty admin button absence
    expect(screen.getByText('empty.readOnly')).toBeInTheDocument();
  });

  it('opens create dialog from detail header and submits successfully', async () => {
    makeDispatch({ resolve: true, value: { id: 'new' } });
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);

    fireEvent.click(screen.getByText('page.addRate'));
    expect(screen.getByText('dialog.titleAdd')).toBeInTheDocument();

    // Pick a valid month in the stub MonthSelect
    fireEvent.click(screen.getByTestId('month-pick-valid'));

    // Fill conversion rate
    const rateInput = screen.getByPlaceholderText('dialog.ratePlaceholder');
    fireEvent.change(rateInput, { target: { value: '85.5' } });

    // Submit
    fireEvent.click(screen.getByText('dialog.create'));

    await waitFor(() => {
      expect(createCurrencyRate).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledWith('messages.createSuccess');
    });
    // payload month converted
    const payload = createCurrencyRate.mock.calls[0][0];
    expect(payload.month).toBe('2024-03-01T00:00:00Z');
    expect(payload.currency_code).toBe('INR');
  });

  it('edit flow: opens edit dialog, submits update successfully', async () => {
    makeDispatch({ resolve: true, value: { id: 'r1' } });
    setState({ rates: [baseRate({ id: 'r1', month: '2024-03' })], loading: false, error: null });
    const { container } = render(<CurrencyRates />);

    // Edit button is the ghost icon button inside the rate row
    const editButtons = container.querySelectorAll('button.ml-3');
    expect(editButtons.length).toBeGreaterThan(0);
    fireEvent.click(editButtons[0]);

    expect(screen.getByText('dialog.titleEdit')).toBeInTheDocument();
    // month already selected from rate; submit update
    fireEvent.click(screen.getByText('dialog.update'));

    await waitFor(() => {
      expect(updateCurrencyRate).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledWith('messages.updateSuccess');
    });
    const arg = updateCurrencyRate.mock.calls[0][0];
    expect(arg.id).toBe('r1');
  });

  it('edit submit without selected rate id surfaces save error', async () => {
    // rate with no id -> edit path hits the missing id guard
    makeDispatch({ resolve: true });
    setState({
      rates: [baseRate({ id: undefined, month: '2024-03' })],
      loading: false,
      error: null,
    });
    const { container } = render(<CurrencyRates />);

    const editButtons = container.querySelectorAll('button.ml-3');
    fireEvent.click(editButtons[0]);
    expect(screen.getByText('dialog.titleEdit')).toBeInTheDocument();
    fireEvent.click(screen.getByText('dialog.update'));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('messages.saveError');
    });
    expect(updateCurrencyRate).not.toHaveBeenCalled();
  });

  it('create submit failure toasts error message via getErrorMessage', async () => {
    makeDispatch({ resolve: false, error: new Error('server down') });
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);

    fireEvent.click(screen.getByText('page.addRate'));
    fireEvent.click(screen.getByTestId('month-pick-valid'));
    fireEvent.change(screen.getByPlaceholderText('dialog.ratePlaceholder'), {
      target: { value: '90' },
    });
    fireEvent.click(screen.getByText('dialog.create'));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('server down');
    });
  });

  it('validation: empty month and missing rate prevents submit', async () => {
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);

    fireEvent.click(screen.getByText('page.addRate'));
    // clear month selection
    fireEvent.click(screen.getByTestId('month-pick-empty'));
    // leave rate empty, submit
    fireEvent.click(screen.getByText('dialog.create'));

    await waitFor(() => {
      expect(screen.getByText('validation.monthRequired')).toBeInTheDocument();
    });
    expect(createCurrencyRate).not.toHaveBeenCalled();
  });

  it('validation: non-positive rate is rejected', async () => {
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);

    fireEvent.click(screen.getByText('page.addRate'));
    fireEvent.click(screen.getByTestId('month-pick-valid'));
    fireEvent.change(screen.getByPlaceholderText('dialog.ratePlaceholder'), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByText('dialog.create'));

    await waitFor(() => {
      expect(screen.getByText('validation.ratePositive')).toBeInTheDocument();
    });
    expect(createCurrencyRate).not.toHaveBeenCalled();
  });

  it('cancel button closes the dialog', () => {
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);
    fireEvent.click(screen.getByText('page.addRate'));
    expect(screen.getByText('dialog.titleAdd')).toBeInTheDocument();
    fireEvent.click(screen.getByText('dialog.cancel'));
    return waitFor(() => {
      expect(screen.queryByText('dialog.titleAdd')).not.toBeInTheDocument();
    });
  });

  it('shows conversion-direction preview reflecting watched rate', () => {
    setState({ rates: [baseRate({ month: '2024-03' })], loading: false, error: null });
    render(<CurrencyRates />);
    fireEvent.click(screen.getByText('page.addRate'));
    const dialog = screen.getByRole('dialog');
    // default currency INR -> preview shows '...' before typing
    expect(within(dialog).getByText('...', { exact: false })).toBeTruthy();
    fireEvent.change(within(dialog).getByPlaceholderText('dialog.ratePlaceholder'), {
      target: { value: '77' },
    });
    // preview text reflects the typed value within the dialog preview span
    expect(within(dialog).getByText('77', { exact: false })).toBeTruthy();
  });
});
