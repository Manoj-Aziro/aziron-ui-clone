import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FinancialInsights from '../FinancialInsights';

const mocks = vi.hoisted(() => ({
  outletContext: {
    filterMode: 'batch',
    activeBatch: 'batch_1',
    selectedMonth: new Date('2026-06-01'),
    fromDate: new Date('2026-04-01'),
    toDate: new Date('2026-05-18'),
  },
  financialTabProps: null,
}));

vi.mock('react-router-dom', () => ({
  useOutletContext: () => mocks.outletContext,
}));

vi.mock('@/components/insurance/financial-insights', () => ({
  default: (props) => {
    mocks.financialTabProps = props;
    return <div data-testid="financial-tab" />;
  },
}));

describe('FinancialInsights page', () => {
  beforeEach(() => {
    mocks.outletContext = {
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: new Date('2026-06-01'),
      fromDate: new Date('2026-04-01'),
      toDate: new Date('2026-05-18'),
    };
    mocks.financialTabProps = null;
  });

  it('renders FinancialTab', () => {
    render(<FinancialInsights />);

    expect(screen.getByTestId('financial-tab')).toBeInTheDocument();
  });

  it('renders without crashing', () => {
    expect(() => render(<FinancialInsights />)).not.toThrow();
  });

  it('passes filterMode from outlet context to FinancialTab', () => {
    mocks.outletContext.filterMode = 'date';

    render(<FinancialInsights />);

    expect(mocks.financialTabProps.filterMode).toBe('date');
  });

  it('passes activeBatch from outlet context to FinancialTab', () => {
    mocks.outletContext.activeBatch = 'batch_2';

    render(<FinancialInsights />);

    expect(mocks.financialTabProps.activeBatch).toBe('batch_2');
  });

  it('passes selectedMonth from outlet context to FinancialTab', () => {
    const date = new Date('2026-02-01');
    mocks.outletContext.selectedMonth = date;

    render(<FinancialInsights />);

    expect(mocks.financialTabProps.selectedMonth).toBe(date);
  });

  it('passes fromDate from outlet context to FinancialTab', () => {
    const date = new Date('2026-01-01');
    mocks.outletContext.fromDate = date;

    render(<FinancialInsights />);

    expect(mocks.financialTabProps.fromDate).toBe(date);
  });

  it('passes toDate from outlet context to FinancialTab', () => {
    const date = new Date('2026-06-30');
    mocks.outletContext.toDate = date;

    render(<FinancialInsights />);

    expect(mocks.financialTabProps.toDate).toBe(date);
  });

  it('passes all context props correctly with default values', () => {
    render(<FinancialInsights />);

    expect(mocks.financialTabProps).toMatchObject({
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: new Date('2026-06-01'),
      fromDate: new Date('2026-04-01'),
      toDate: new Date('2026-05-18'),
    });
  });
});
