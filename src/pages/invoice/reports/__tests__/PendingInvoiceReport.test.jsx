import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PendingInvoiceReport from '../PendingInvoiceReport';

const reportSpy = vi.fn();

vi.mock('@/components/invoice/reports/MonthlyRevenueMatrixReport', () => ({
  MonthlyRevenueMatrixReport: (props) => {
    reportSpy(props);
    return <div data-testid="monthly-revenue-matrix-report">Monthly Revenue Report</div>;
  },
}));

describe('PendingInvoiceReport wrapper', () => {
  it('wires props to MonthlyRevenueMatrixReport', () => {
    render(<PendingInvoiceReport />);

    expect(screen.getByTestId('monthly-revenue-matrix-report')).toBeInTheDocument();
    expect(reportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mode: 'project',
        reportVariant: 'pending-invoices',
        title: 'Pending Invoice Report',
        description:
          'Review month-wise outstanding amounts by project with customer and billing book filters across a selected month range',
      })
    );
  });
});
