import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CustomerRevenueReport from '../CustomerRevenueReport';
import ProjectRevenueReport from '../ProjectRevenueReport';

const reportSpy = vi.fn();

vi.mock('@/components/invoice/reports/MonthlyRevenueMatrixReport', () => ({
  MonthlyRevenueMatrixReport: (props) => {
    reportSpy(props);
    return <div data-testid="monthly-revenue-matrix-report">Monthly Revenue Report</div>;
  },
}));

describe('monthly revenue page wrappers', () => {
  it('wires CustomerRevenueReport props to MonthlyRevenueMatrixReport', () => {
    render(<CustomerRevenueReport />);

    expect(screen.getByTestId('monthly-revenue-matrix-report')).toBeInTheDocument();
    expect(reportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mode: 'customer',
        reportVariant: 'project-total-revenue',
        title: 'Customer Revenue Report',
        description:
          'Review month-wise revenue by customer with billing book filters across a selected month range',
      })
    );
  });

  it('wires ProjectRevenueReport props to MonthlyRevenueMatrixReport', () => {
    render(<ProjectRevenueReport />);

    expect(screen.getByTestId('monthly-revenue-matrix-report')).toBeInTheDocument();
    expect(reportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mode: 'project',
        reportVariant: 'project-total-revenue',
        title: 'Project Revenue Report',
        description:
          'Review month-wise revenue by project with customer and billing book filters across a selected month range',
      })
    );
  });
});
