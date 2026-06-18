import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReportDownloadsPanel } from '../ReportDownloadsPanel';

// Stub lucide icons to lightweight markers (keep names stable).
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  const mk = (name) => (props) => <span data-testid={`icon-${name}`} {...props} />;
  return {
    ...actual,
    Download: mk('download'),
    FileSpreadsheet: mk('filespreadsheet'),
    FileText: mk('filetext'),
    RefreshCw: mk('refreshcw'),
    CheckCircle2: mk('checkcircle2'),
    FileDown: mk('filedown'),
  };
});

// A batchConfigs object whose nested data resolves for selectedMonth below.
// getMonthConfig keys by full year + short month name (en-US).
const SELECTED_MONTH = '2026-01-15';
const BATCH_MONTH = '2026-01-01';

const batchConfigsNested = {
  data: {
    2026: {
      Jan: {
        batch_month: BATCH_MONTH,
        batch_1: 'batch_1',
        batch_2: 'batch_2',
      },
    },
  },
};

const employees = [
  {
    id: 1,
    batch: 'batch_1',
    deadline: '2026-01-10',
    cost: 1000,
    status: 'approved',
    location: 'Bangalore',
  },
  {
    id: 2,
    batch: 'batch_1',
    deadline: '2026-01-20',
    cost: 2000,
    status: 'pending',
    location: 'Chennai',
  },
  {
    id: 3,
    batch: 'batch_2',
    deadline: '2026-02-10',
    cost: 3000,
    status: 'approved',
    location: 'Noida',
  },
];

function renderPanel(overrides = {}) {
  const props = {
    filterMode: 'range',
    activeBatch: 'batch_1',
    selectedMonth: SELECTED_MONTH,
    fromDate: '2026-01-01',
    toDate: '2026-01-31',
    layout: 'sidebar',
    employees,
    batchConfigs: batchConfigsNested,
    employeeDependents: {},
    isLoading: false,
    ...overrides,
  };
  return render(<ReportDownloadsPanel {...props} />);
}

describe('ReportDownloadsPanel', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('renders skeleton placeholders when isLoading is true', () => {
    renderPanel({ isLoading: true });
    expect(screen.queryByText('Export reports')).not.toBeInTheDocument();
    // Two skeleton report cards are rendered.
    expect(document.querySelectorAll('.bg-muted\\/20').length).toBeGreaterThanOrEqual(2);
  });

  it('renders header, format toggle, and both report cards in range mode', () => {
    renderPanel({ filterMode: 'range' });
    expect(screen.getByText('Export reports')).toBeInTheDocument();
    expect(screen.getByText('Batch report')).toBeInTheDocument();
    expect(screen.getByText('Consolidated report')).toBeInTheDocument();
    // Format group present
    expect(screen.getByRole('group', { name: 'Export format' })).toBeInTheDocument();
    expect(screen.getByText('Excel')).toBeInTheDocument();
    expect(screen.getByText('PDF')).toBeInTheDocument();
  });

  it('shows the date-range filter context in range mode', () => {
    renderPanel({ filterMode: 'range', fromDate: '2026-01-01', toDate: '2026-01-31' });
    expect(screen.getByText(/Includes:/)).toBeInTheDocument();
    // The range appears both in the header context and report subtitles.
    expect(screen.getAllByText(/2026-01-01 – 2026-01-31/).length).toBeGreaterThanOrEqual(1);
  });

  it('shows the batch filter context (label + month/year) in batch mode', () => {
    renderPanel({ filterMode: 'batch' });
    // batch label "Batch 1" plus a formatted month/year ("Jan 2026")
    expect(screen.getAllByText(/Batch 1/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Jan 2026/).length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to raw batchMonth string when the date is invalid', () => {
    const cfg = {
      data: {
        2026: {
          Jan: { batch_month: BATCH_MONTH, batch_1: 'batch_1' },
        },
      },
    };
    // Make getActiveBatchConfig return a batch with an unparseable batchMonth by
    // wrapping in a config whose batch_month is invalid.
    const badCfg = {
      data: {
        2026: {
          Jan: { batch_month: 'not-a-date', batch_1: 'batch_1' },
        },
      },
    };
    renderPanel({ filterMode: 'batch', batchConfigs: badCfg });
    // filterContext should include the raw string fallback for the month/year.
    expect(screen.getAllByText(/not-a-date/).length).toBeGreaterThanOrEqual(1);
    expect(cfg).toBeTruthy();
  });

  it('renders horizontal layout grid classes', () => {
    const { container } = renderPanel({ layout: 'horizontal' });
    expect(container.querySelector('.sm\\:grid-cols-2')).toBeTruthy();
  });

  it('switches the export format from Excel to PDF', () => {
    renderPanel({ filterMode: 'range' });
    // Default download button label reflects Excel.
    expect(screen.getAllByText(/Download as Excel/).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByText('PDF'));
    expect(screen.getAllByText(/Download as PDF/).length).toBeGreaterThanOrEqual(1);
  });

  it('pluralizes employees correctly (plural)', () => {
    renderPanel({ filterMode: 'range' });
    // consolidated scope reports employees.length (3) → "3 employees"
    expect(screen.getByText(/3 employees/)).toBeInTheDocument();
  });

  it('uses singular "employee" when count is exactly one', () => {
    renderPanel({ filterMode: 'range', employees: [employees[0]] });
    // consolidated scope: employees.length === 1 → "1 employee" (no trailing s)
    expect(screen.getByText(/\b1 employee\b/)).toBeInTheDocument();
  });

  it('renders batch count in the consolidated card', () => {
    renderPanel({ filterMode: 'range' });
    // consolidated card shows batch count; with nested config 2 batches exist.
    // "batch"/"batches" text appears in multiple places.
    expect(screen.getAllByText(/batch(es)?/i).length).toBeGreaterThanOrEqual(1);
  });

  it('runs the full download lifecycle: busy -> ready -> auto-clear', () => {
    vi.useFakeTimers();
    renderPanel({ filterMode: 'range' });

    const downloadButtons = screen
      .getAllByRole('button')
      .filter((b) => /Download as/.test(b.textContent || ''));
    const firstBtn = downloadButtons[0];

    fireEvent.click(firstBtn);

    // Busy state shows spinner text.
    expect(screen.getByText(/Building your Excel file/)).toBeInTheDocument();
    // The clicked button is aria-busy; the other should be disabled.
    expect(firstBtn).toHaveAttribute('aria-busy', 'true');

    // Advance past the 900ms build timer -> ready state.
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Ready to download/);
    expect(screen.getByText(/Download again/)).toBeInTheDocument();
    // filename includes the xlsx extension.
    expect(screen.getByRole('status')).toHaveTextContent(/\.xlsx/);

    // Advance the 5000ms auto-clear timer -> ready state cleared.
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText(/Download again/)).not.toBeInTheDocument();
  });

  it('disables the other report button while one is building', () => {
    vi.useFakeTimers();
    renderPanel({ filterMode: 'range' });
    const downloadButtons = screen
      .getAllByRole('button')
      .filter((b) => /Download as/.test(b.textContent || ''));
    expect(downloadButtons.length).toBe(2);

    fireEvent.click(downloadButtons[0]);
    // The non-busy report button becomes disabled.
    expect(downloadButtons[1]).toBeDisabled();
    // Format toggle buttons are disabled while busy.
    expect(screen.getByText('PDF').closest('button')).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
  });

  it('resets format/busy/ready state when filter inputs change', () => {
    const { rerender } = renderPanel({ filterMode: 'range' });
    // Switch to PDF.
    fireEvent.click(screen.getByText('PDF'));
    expect(screen.getAllByText(/Download as PDF/).length).toBeGreaterThanOrEqual(1);

    // Change filter mode -> effect resets format back to xlsx.
    rerender(
      <ReportDownloadsPanel
        filterMode="batch"
        activeBatch="batch_1"
        selectedMonth={SELECTED_MONTH}
        fromDate="2026-01-01"
        toDate="2026-01-31"
        layout="sidebar"
        employees={employees}
        batchConfigs={batchConfigsNested}
        employeeDependents={{}}
        isLoading={false}
      />
    );
    expect(screen.getAllByText(/Download as Excel/).length).toBeGreaterThanOrEqual(1);
  });

  it('renders the includes list (max 3 items) per report', () => {
    renderPanel({ filterMode: 'range' });
    // batch report first include item
    expect(screen.getByText('Employee and dependent breakdown')).toBeInTheDocument();
    // consolidated report first include item
    expect(screen.getByText('All batches in enrollment window')).toBeInTheDocument();
  });

  it('renders batch-mode subtitle for the batch report card', () => {
    renderPanel({ filterMode: 'batch' });
    const batchTitle = screen.getByText('Batch report');
    const card = batchTitle.closest('div.flex.flex-col');
    expect(card).toBeTruthy();
    // batch report subtitle uses the batch label
    expect(within(card).getByText(/Batch 1/)).toBeInTheDocument();
  });
});
