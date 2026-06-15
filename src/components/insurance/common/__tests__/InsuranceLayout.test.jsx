import { render, screen, act } from '@testing-library/react';
import { describe, beforeEach, expect, it, vi } from 'vitest';

import InsuranceLayout from '../InsuranceLayout';

const mocks = vi.hoisted(() => ({
  outletContext: null,
  headerProps: null,
}));

vi.mock('react-router-dom', () => ({
  Outlet: ({ context }) => {
    mocks.outletContext = context;
    return <div data-testid="outlet" />;
  },
}));

vi.mock('@/components/layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

vi.mock('../InsuranceHeader', () => ({
  default: (props) => {
    mocks.headerProps = props;
    return <div data-testid="insurance-header" />;
  },
}));

vi.mock('../Container', () => ({
  default: ({ children }) => <div data-testid="container">{children}</div>,
}));

describe('InsuranceLayout', () => {
  beforeEach(() => {
    mocks.outletContext = null;
    mocks.headerProps = null;
  });

  it('renders Layout, Container, InsuranceHeader and Outlet', () => {
    render(<InsuranceLayout />);
    expect(screen.getByTestId('layout')).toBeInTheDocument();
    expect(screen.getByTestId('container')).toBeInTheDocument();
    expect(screen.getByTestId('insurance-header')).toBeInTheDocument();
    expect(screen.getByTestId('outlet')).toBeInTheDocument();
  });

  it('provides default filter state to outlet context', () => {
    render(<InsuranceLayout />);
    expect(mocks.outletContext.filterMode).toBe('batch');
    expect(mocks.outletContext.activeBatch).toBe('batch_1');
    expect(mocks.outletContext.selectedMonth).toBeNull();
    expect(mocks.outletContext.fromDate).toBeInstanceOf(Date);
    expect(mocks.outletContext.toDate).toBeInstanceOf(Date);
  });

  it('passes filter state and setter functions to InsuranceHeader', () => {
    render(<InsuranceLayout />);
    expect(mocks.headerProps.filterMode).toBe('batch');
    expect(mocks.headerProps.activeBatch).toBe('batch_1');
    expect(typeof mocks.headerProps.setFilterMode).toBe('function');
    expect(typeof mocks.headerProps.setActiveBatch).toBe('function');
    expect(typeof mocks.headerProps.setSelectedMonth).toBe('function');
    expect(typeof mocks.headerProps.setFromDate).toBe('function');
    expect(typeof mocks.headerProps.setToDate).toBe('function');
  });

  it('updates outlet context filterMode when setter is called', () => {
    render(<InsuranceLayout />);
    act(() => {
      mocks.headerProps.setFilterMode('date');
    });
    expect(mocks.outletContext.filterMode).toBe('date');
  });

  it('updates outlet context activeBatch when setter is called', () => {
    render(<InsuranceLayout />);
    act(() => {
      mocks.headerProps.setActiveBatch('batch_2');
    });
    expect(mocks.outletContext.activeBatch).toBe('batch_2');
  });

  it('updates outlet context selectedMonth when setter is called', () => {
    render(<InsuranceLayout />);
    const newDate = new Date('2026-03-01');
    act(() => {
      mocks.headerProps.setSelectedMonth(newDate);
    });
    expect(mocks.outletContext.selectedMonth).toEqual(newDate);
  });

  it('updates outlet context fromDate when setter is called', () => {
    render(<InsuranceLayout />);
    const newDate = new Date('2026-01-01');
    act(() => {
      mocks.headerProps.setFromDate(newDate);
    });
    expect(mocks.outletContext.fromDate).toEqual(newDate);
  });

  it('updates outlet context toDate when setter is called', () => {
    render(<InsuranceLayout />);
    const newDate = new Date('2026-12-31');
    act(() => {
      mocks.headerProps.setToDate(newDate);
    });
    expect(mocks.outletContext.toDate).toEqual(newDate);
  });

  it('renders outlet inside a main element', () => {
    render(<InsuranceLayout />);
    const outlet = screen.getByTestId('outlet');
    expect(outlet.closest('main')).not.toBeNull();
  });

  it('renders InsuranceHeader inside a header element', () => {
    render(<InsuranceLayout />);
    const header = screen.getByTestId('insurance-header');
    expect(header.closest('header')).not.toBeNull();
  });
});
