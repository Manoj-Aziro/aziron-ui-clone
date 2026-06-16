import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...rest }) => (
    <button onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  ),
}));

vi.mock('../../common/data', () => ({
  REPORT_DEFS: {
    enrollment: {
      title: 'Enrollment Report',
      description: 'Enrollment details',
      icon: () => <span data-testid="report-icon" />,
      includes: ['Employee name', 'Status', 'Premium', 'Extra'],
    },
    premium: {
      title: 'Premium Report',
      description: 'Premium details',
      icon: () => <span data-testid="report-icon" />,
      includes: ['Age band', 'Amount'],
    },
  },
}));

vi.mock('../../common/api-batches', () => ({
  getActiveBatchConfig: () => ({
    label: 'Batch 1',
    batchMonth: '2026-04-01',
    batchName: 'batch_1',
  }),
}));

vi.mock('../utils', () => ({
  getFilteredEmployees: ({ employees }) => employees ?? [],
  buildReportScope: (id) => ({
    filename: `report-${id}`,
    subtitle: `Scope ${id}`,
    employees: 2,
    batches: 1,
  }),
}));

vi.mock('lucide-react', () => ({
  Download: () => <span data-testid="icon" />,
  FileSpreadsheet: () => <span data-testid="icon" />,
  FileText: () => <span data-testid="icon" />,
  RefreshCw: () => <span data-testid="icon" />,
  CheckCircle2: () => <span data-testid="icon" />,
}));

import { ReportDownloadsPanel } from '../ReportDownloadsPanel';

const baseProps = {
  filterMode: 'batch',
  activeBatch: 'batch_1',
  selectedMonth: new Date('2026-04-01'),
  fromDate: new Date('2026-04-01'),
  toDate: new Date('2026-04-30'),
  employees: [{ id: 'e1' }, { id: 'e2' }],
  batchConfigs: [],
  employeeDependents: {},
};

describe('ReportDownloadsPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('renders loading skeletons', () => {
    render(<ReportDownloadsPanel {...baseProps} isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders report cards from REPORT_DEFS', () => {
    render(<ReportDownloadsPanel {...baseProps} />);
    expect(screen.getByText('Enrollment Report')).toBeInTheDocument();
    expect(screen.getByText('Premium Report')).toBeInTheDocument();
  });

  it('shows batch filter context', () => {
    render(<ReportDownloadsPanel {...baseProps} />);
    expect(screen.getByText(/Batch 1/)).toBeInTheDocument();
  });

  it('shows range filter context when in range mode', () => {
    render(<ReportDownloadsPanel {...baseProps} filterMode="range" />);
    expect(screen.getByText(/Includes:/)).toBeInTheDocument();
  });

  it('switches export format to PDF', () => {
    render(<ReportDownloadsPanel {...baseProps} />);
    fireEvent.click(screen.getByText('PDF'));
    expect(screen.getAllByText(/Download as PDF/).length).toBeGreaterThan(0);
  });

  it('download button enters busy then ready state', () => {
    render(<ReportDownloadsPanel {...baseProps} />);
    const downloadBtns = screen.getAllByText(/Download as Excel/);
    fireEvent.click(downloadBtns[0]);
    // busy state
    expect(screen.getByText(/Building your Excel file/)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText(/Ready to download/)).toBeInTheDocument();
  });

  it('renders horizontal layout variant', () => {
    render(<ReportDownloadsPanel {...baseProps} layout="horizontal" />);
    expect(screen.getByText('Export reports')).toBeInTheDocument();
  });

  it('renders with empty employees list', () => {
    render(<ReportDownloadsPanel {...baseProps} employees={[]} />);
    expect(screen.getByText('Export reports')).toBeInTheDocument();
  });
});
