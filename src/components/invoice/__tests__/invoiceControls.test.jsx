import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  canEditInvoice: vi.fn(),
  formatCurrency: vi.fn(),
  formatDate: vi.fn(),
  getStatusColor: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  DollarSign: (props) => <svg data-testid="icon-dollar" {...props} />,
  ChevronsUpDown: (props) => <svg data-testid="icon-chevrons" {...props} />,
  Calendar: (props) => <svg data-testid="icon-calendar" {...props} />,
  CreditCard: (props) => <svg data-testid="icon-credit-card" {...props} />,
  Banknote: (props) => <svg data-testid="icon-banknote" {...props} />,
  Check: (props) => <svg data-testid="icon-check" {...props} />,
  Wallet: (props) => <svg data-testid="icon-wallet" {...props} />,
  MoreHorizontal: (props) => <svg data-testid="icon-more" {...props} />,
  Eye: (props) => <svg data-testid="icon-eye" {...props} />,
  Edit: (props) => <svg data-testid="icon-edit" {...props} />,
}));

vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (...args) => mockState.formatCurrency(...args),
  formatDate: (...args) => mockState.formatDate(...args),
  getStatusColor: (...args) => mockState.getStatusColor(...args),
}));

vi.mock('@/pages/invoice/shared/invoicePresentation', () => ({
  canEditInvoice: (...args) => mockState.canEditInvoice(...args),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('@/components/ui/select', () => {
  const SelectItem = ({ children }) => <div>{children}</div>;

  const collectSelectValues = (children, values = []) => {
    React.Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) {
        return;
      }
      if (child.type === SelectItem && child.props.value) {
        values.push({ value: child.props.value, label: child.props.children });
      }
      if (child.props.children) {
        collectSelectValues(child.props.children, values);
      }
    });
    return values;
  };

  const Select = ({ children, onValueChange, disabled, value }) => {
    const values = collectSelectValues(children);
    return (
      <div data-testid="select-root" data-disabled={String(disabled)} data-value={value || ''}>
        {children}
        {values.map((item) => (
          <button key={item.value} type="button" onClick={() => onValueChange?.(item.value)}>
            {`select-${item.value}`}
          </button>
        ))}
      </div>
    );
  };

  return {
    Select,
    SelectTrigger: ({ children, className }) => (
      <button type="button" className={className}>
        {children}
      </button>
    ),
    SelectValue: ({ children, placeholder }) => <span>{children || placeholder || ''}</span>,
    SelectContent: ({ children }) => <div>{children}</div>,
    SelectItem,
  };
});

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, onOpenChange, open }) => (
    <div data-testid="popover-root" data-open={String(open)}>
      {children}
      <button type="button" onClick={() => onOpenChange?.(true)}>
        open-popover
      </button>
      <button type="button" onClick={() => onOpenChange?.(false)}>
        close-popover
      </button>
    </div>
  ),
  PopoverTrigger: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children, className }) => <div className={className}>{children}</div>,
}));

vi.mock('@/components/ui/calendar', () => ({
  Calendar: ({ mode = 'single', onSelect, disabled, selected, defaultMonth }) => (
    <div
      data-testid={`calendar-${mode}`}
      data-disabled-future={String(disabled?.(new Date('2999-01-01')))}
      data-selected={JSON.stringify(selected || null)}
      data-default-month={defaultMonth ? defaultMonth.toISOString() : ''}
    >
      {mode === 'single' ? (
        <button type="button" onClick={() => onSelect?.(new Date('2024-02-14T00:00:00.000Z'))}>
          pick-single-date
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onSelect?.({ from: new Date('2024-02-01T00:00:00.000Z') })}
          >
            pick-range-start
          </button>
          <button
            type="button"
            onClick={() =>
              onSelect?.({
                from: new Date('2024-02-01T00:00:00.000Z'),
                to: new Date('2024-02-10T00:00:00.000Z'),
              })
            }
          >
            pick-range-full
          </button>
        </>
      )}
    </div>
  ),
}));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }) => <div>{children}</div>,
  DropdownMenuContent: ({ children, className }) => <div className={className}>{children}</div>,
  DropdownMenuItem: ({ children, onClick }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));

import { CurrencyDisplay } from '../CurrencyDisplay';
import { CurrencySelector } from '../CurrencySelector';
import { DateDisplay } from '../DateDisplay';
import { DatePicker } from '../DatePicker';
import { DateRangePicker } from '../DateRangePicker';
import { InvoiceStatusBadge } from '../InvoiceStatusBadge';
import { InvoiceTableActions } from '../InvoiceTableActions';
import { CardLoadingSkeleton, TableLoadingSkeleton } from '../LoadingSkeleton';
import { MonthSelect } from '../MonthSelect';
import { PaymentMethodBadge } from '../PaymentMethodBadge';

describe('invoice controls and primitives', () => {
  beforeEach(() => {
    mockState.canEditInvoice.mockReset();
    mockState.formatCurrency.mockReset();
    mockState.formatDate.mockReset();
    mockState.getStatusColor.mockReset();

    mockState.formatCurrency.mockImplementation((amount, currency) => `${currency}:${amount}`);
    mockState.formatDate.mockImplementation((value) => `date:${value}`);
    mockState.getStatusColor.mockImplementation((status) => `status-${status || 'unknown'}`);
    mockState.canEditInvoice.mockReturnValue(true);
  });

  it('renders formatted currency and date displays via invoice service helpers', () => {
    render(
      <div>
        <CurrencyDisplay amount={99.5} currency="USD" />
        <DateDisplay date="2026-04-20" />
      </div>
    );

    expect(screen.getByText('USD:99.5')).toBeInTheDocument();
    expect(screen.getByText('date:2026-04-20')).toBeInTheDocument();
    expect(mockState.formatCurrency).toHaveBeenCalledWith(99.5, 'USD');
    expect(mockState.formatDate).toHaveBeenCalledWith('2026-04-20');
  });

  it('renders invoice status badges for explicit and fallback statuses', () => {
    const { rerender } = render(<InvoiceStatusBadge status="partially_paid" />);

    expect(screen.getByText('PARTIALLY PAID')).toHaveClass('status-partially_paid');

    rerender(<InvoiceStatusBadge status={undefined} />);
    expect(screen.getByText('UNKNOWN')).toHaveClass('status-unknown');
  });

  it('renders payment method icons for known and unknown methods', () => {
    const { rerender } = render(<PaymentMethodBadge method="wire transfer" />);
    expect(screen.getByTestId('icon-banknote')).toBeInTheDocument();
    expect(screen.getByText('wire transfer')).toBeInTheDocument();

    rerender(<PaymentMethodBadge method="ach" />);
    expect(screen.getByTestId('icon-credit-card')).toBeInTheDocument();

    rerender(<PaymentMethodBadge method="check" />);
    expect(screen.getByTestId('icon-check')).toBeInTheDocument();

    rerender(<PaymentMethodBadge method="cash" />);
    expect(screen.getByTestId('icon-wallet')).toBeInTheDocument();

    rerender(<PaymentMethodBadge method={null} />);
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByTestId('icon-credit-card')).toBeInTheDocument();
  });

  it('renders table and card loading skeleton counts from props', () => {
    const { rerender } = render(<TableLoadingSkeleton rows={2} columns={3} />);
    expect(screen.getAllByTestId('skeleton')).toHaveLength(6);

    rerender(<CardLoadingSkeleton count={2} />);
    expect(screen.getAllByTestId('skeleton')).toHaveLength(6);
  });

  it('renders currency selector defaults and forwards currency selection', () => {
    const onChange = vi.fn();

    render(<CurrencySelector onChange={onChange} className="currency-x" />);

    expect(screen.getByTestId('icon-dollar')).toBeInTheDocument();
    expect(document.querySelector('.currency-x')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'select-INR' }));
    expect(onChange).toHaveBeenCalledWith('INR');
  });

  it('renders date picker placeholder and selected date while forwarding selections', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DatePicker value={undefined} onChange={onChange} className="dp" />
    );

    expect(screen.getByText('Pick a date')).toBeInTheDocument();
    expect(document.querySelector('.dp')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-single')).toHaveAttribute('data-disabled-future', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'pick-single-date' }));
    expect(onChange).toHaveBeenCalledWith(new Date('2024-02-14T00:00:00.000Z'));

    rerender(<DatePicker value={new Date('2024-02-14T00:00:00.000Z')} onChange={onChange} />);
    expect(screen.getByText('Feb 14, 2024')).toBeInTheDocument();
  });

  it('renders date range picker states and forwards range selections', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DateRangePicker value={undefined} onChange={onChange} className="dr" />
    );

    expect(screen.getByText('Pick a date range')).toBeInTheDocument();
    expect(document.querySelector('.dr')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-range')).toHaveAttribute('data-disabled-future', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'pick-range-start' }));
    expect(onChange).toHaveBeenCalledWith({ from: new Date('2024-02-01T00:00:00.000Z') });

    rerender(
      <DateRangePicker value={{ from: new Date('2024-02-01T00:00:00.000Z') }} onChange={onChange} />
    );
    expect(screen.getByText('Feb 01, 2024')).toBeInTheDocument();

    rerender(
      <DateRangePicker
        value={{
          from: new Date('2024-02-01T00:00:00.000Z'),
          to: new Date('2024-02-10T00:00:00.000Z'),
        }}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Feb 01, 2024 - Feb 10, 2024')).toBeInTheDocument();
  });

  it('supports date range selection when onChange is not provided', () => {
    render(<DateRangePicker value={undefined} />);

    fireEvent.click(screen.getByRole('button', { name: 'pick-range-full' }));
    expect(screen.getByTestId('calendar-range')).toBeInTheDocument();
  });

  it('shows invoice table actions with edit enabled and disabled branches', () => {
    const onView = vi.fn();
    const onEdit = vi.fn();
    const rowClick = vi.fn();

    const { rerender } = render(
      <div onClick={rowClick}>
        <InvoiceTableActions invoice={{ id: 'i-1' }} onView={onView} onEdit={onEdit} />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(rowClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /View Details/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledTimes(1);

    mockState.canEditInvoice.mockReturnValue(false);
    rerender(<InvoiceTableActions invoice={{ id: 'i-2' }} onView={onView} onEdit={onEdit} />);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('handles month select invalid input, custom year ranges, and month/year emissions', () => {
    const onChange = vi.fn();
    const onSelectionChange = vi.fn();

    const { rerender } = render(
      <MonthSelect
        value="1999-12"
        onChange={onChange}
        onSelectionChange={onSelectionChange}
        yearStart={2000}
        yearEnd={2002}
        invalid
        className="month-x"
      />
    );

    expect(document.querySelector('.month-x')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'December' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'select-1999' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'select-1999' }).length).toBeGreaterThan(0);
    expect(document.querySelector('.border-red-500')).toBeInTheDocument();
    expect(onSelectionChange).toHaveBeenCalledWith({ year: '1999', month: '12' });

    rerender(
      <MonthSelect value="" onChange={onChange} onSelectionChange={onSelectionChange} disabled />
    );

    expect(screen.getAllByTestId('select-root')[0]).toHaveAttribute('data-disabled', 'true');
    fireEvent.click(screen.getAllByRole('button', { name: 'select-02' })[0]);
    expect(onChange).toHaveBeenCalledWith('');

    rerender(
      <MonthSelect value="2024-02" onChange={onChange} onSelectionChange={onSelectionChange} />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'select-2025' })[0]);
    expect(onChange).toHaveBeenCalledWith('2025-02');
  });
});
