import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Overview from '../Overview';

const mocks = vi.hoisted(() => ({
  outletContext: {
    filterMode: 'batch',
    activeBatch: 'batch_1',
    selectedMonth: new Date('2026-06-01'),
    fromDate: new Date('2026-04-01'),
    toDate: new Date('2026-05-18'),
  },
  overviewProps: null,
}));

vi.mock('react-router-dom', () => ({
  useOutletContext: () => mocks.outletContext,
}));

vi.mock('@/components/insurance/overview', () => ({
  default: (props) => {
    mocks.overviewProps = props;
    return <div data-testid="overview-comp" />;
  },
}));

describe('Overview page', () => {
  beforeEach(() => {
    mocks.outletContext = {
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: new Date('2026-06-01'),
      fromDate: new Date('2026-04-01'),
      toDate: new Date('2026-05-18'),
    };
    mocks.overviewProps = null;
  });

  it('renders OverviewComp', () => {
    render(<Overview />);

    expect(screen.getByTestId('overview-comp')).toBeInTheDocument();
  });

  it('renders without crashing', () => {
    expect(() => render(<Overview />)).not.toThrow();
  });

  it('renders wrapper div with correct className', () => {
    const { container } = render(<Overview />);

    const wrapper = container.firstChild;

    expect(wrapper).toHaveClass('flex', 'flex-col', 'gap-4');
  });

  it('OverviewComp is nested inside the wrapper div', () => {
    const { container } = render(<Overview />);

    const wrapper = container.firstChild;
    const overviewComp = screen.getByTestId('overview-comp');

    expect(wrapper).toContainElement(overviewComp);
  });

  it('passes filterMode from outlet context to OverviewComp', () => {
    mocks.outletContext.filterMode = 'date';

    render(<Overview />);

    expect(mocks.overviewProps.filterMode).toBe('date');
  });

  it('passes activeBatch from outlet context to OverviewComp', () => {
    mocks.outletContext.activeBatch = 'batch_2';

    render(<Overview />);

    expect(mocks.overviewProps.activeBatch).toBe('batch_2');
  });

  it('passes selectedMonth from outlet context to OverviewComp', () => {
    const date = new Date('2026-02-01');
    mocks.outletContext.selectedMonth = date;

    render(<Overview />);

    expect(mocks.overviewProps.selectedMonth).toBe(date);
  });

  it('passes fromDate from outlet context to OverviewComp', () => {
    const date = new Date('2026-02-01');
    mocks.outletContext.fromDate = date;

    render(<Overview />);

    expect(mocks.overviewProps.fromDate).toBe(date);
  });

  it('passes toDate from outlet context to OverviewComp', () => {
    const date = new Date('2026-03-31');
    mocks.outletContext.toDate = date;

    render(<Overview />);

    expect(mocks.overviewProps.toDate).toBe(date);
  });

  it('passes all context props correctly with default values', () => {
    render(<Overview />);

    expect(mocks.overviewProps).toMatchObject({
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: new Date('2026-06-01'),
      fromDate: new Date('2026-04-01'),
      toDate: new Date('2026-05-18'),
    });
  });
});
