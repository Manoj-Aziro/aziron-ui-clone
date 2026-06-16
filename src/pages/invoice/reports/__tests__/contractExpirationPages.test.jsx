import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CustomerMsaReport from '../CustomerMsaReport';
import ProjectSowReport from '../ProjectSowReport';

const reportSpy = vi.fn();

vi.mock('@/components/invoice/reports/ContractExpirationReport', () => ({
  default: (props) => {
    reportSpy(props);
    return <div data-testid="contract-expiration-report">Contract Expiration Report</div>;
  },
}));

describe('contract expiration page wrappers', () => {
  it('wires CustomerMsaReport props to ContractExpirationReport', () => {
    render(<CustomerMsaReport />);

    expect(screen.getByTestId('contract-expiration-report')).toBeInTheDocument();
    expect(reportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportType: 'customer',
        title: 'Customer MSA Report',
        description:
          'Track active customers by MSA end date and act quickly on upcoming expirations.',
      })
    );
  });

  it('wires ProjectSowReport props to ContractExpirationReport', () => {
    render(<ProjectSowReport />);

    expect(screen.getByTestId('contract-expiration-report')).toBeInTheDocument();
    expect(reportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportType: 'project',
        title: 'Project SOW Report',
        description:
          'Track active projects by SOW end date with customer context to avoid delivery interruptions.',
      })
    );
  });
});
