import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  Calendar: (props) => <svg data-testid="calendar-icon" {...props} />,
}));

// Keep popover content always rendered so the Calendar (and its callbacks) are reachable.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div data-testid="popover">{children}</div>,
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children, className, align }) => (
    <div data-testid="popover-content" className={className} data-align={align}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, id, variant }) => (
    <button data-testid="button" id={id} className={className} data-variant={variant}>
      {children}
    </button>
  ),
}));

// Stub Calendar: expose props so tests can drive onSelect and exercise the `disabled` predicate.
vi.mock('@/components/ui/calendar', () => ({
  Calendar: ({ onSelect, selected, defaultMonth, mode, numberOfMonths, disabled }) => {
    // Exercise the disabled(date) branch deterministically.
    const past = disabled?.(new Date('2000-01-01'));
    const future = disabled?.(new Date('3000-01-01'));
    return (
      <div
        data-testid="calendar"
        data-mode={mode}
        data-months={String(numberOfMonths)}
        data-has-selected={String(!!selected)}
        data-default-month={defaultMonth ? defaultMonth.toISOString() : ''}
        data-disabled-past={String(past)}
        data-disabled-future={String(future)}
      >
        <button
          data-testid="select-range"
          onClick={() => onSelect({ from: new Date('2024-01-01'), to: new Date('2024-01-31') })}
        >
          select range
        </button>
        <button
          data-testid="select-from-only"
          onClick={() => onSelect({ from: new Date('2024-02-10'), to: undefined })}
        >
          select from only
        </button>
        <button data-testid="select-undefined" onClick={() => onSelect(undefined)}>
          clear
        </button>
      </div>
    );
  },
}));

import { DateRangePicker } from '../DateRangePicker';

describe('DateRangePicker', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-17T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows placeholder when no value is provided', () => {
    render(<DateRangePicker />);
    expect(screen.getByText('Pick a date range')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-icon')).toBeInTheDocument();
  });

  it('renders a full range when both from and to are set', () => {
    const value = { from: new Date('2024-01-01T00:00:00'), to: new Date('2024-01-31T00:00:00') };
    render(<DateRangePicker value={value} />);
    expect(screen.getByText(/Jan 01, 2024/)).toBeInTheDocument();
    expect(screen.getByText(/Jan 31, 2024/)).toBeInTheDocument();
    // Placeholder must not show.
    expect(screen.queryByText('Pick a date range')).not.toBeInTheDocument();
  });

  it('renders only the from date when to is missing', () => {
    const value = { from: new Date('2024-02-10T00:00:00'), to: undefined };
    render(<DateRangePicker value={value} />);
    expect(screen.getByText('Feb 10, 2024')).toBeInTheDocument();
    expect(screen.queryByText('Pick a date range')).not.toBeInTheDocument();
  });

  it('applies a custom className to the wrapper', () => {
    const { container } = render(<DateRangePicker className="custom-wrapper" />);
    const wrapper = container.querySelector('.custom-wrapper');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveClass('grid', 'gap-2');
  });

  it('passes range mode and two-month config to the Calendar', () => {
    render(<DateRangePicker />);
    const calendar = screen.getByTestId('calendar');
    expect(calendar).toHaveAttribute('data-mode', 'range');
    expect(calendar).toHaveAttribute('data-months', '2');
    // disabled predicate: past dates allowed, future dates blocked.
    expect(calendar).toHaveAttribute('data-disabled-past', 'false');
    expect(calendar).toHaveAttribute('data-disabled-future', 'true');
  });

  it('calls onChange and updates the label when a full range is selected', () => {
    const onChange = vi.fn();
    render(<DateRangePicker onChange={onChange} />);

    fireEvent.click(screen.getByTestId('select-range'));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      from: new Date('2024-01-01'),
      to: new Date('2024-01-31'),
    });
    // The trigger label now reflects the selected range.
    expect(screen.getByText(/Jan 01, 2024/)).toBeInTheDocument();
    expect(screen.getByText(/Jan 31, 2024/)).toBeInTheDocument();
  });

  it('updates internal state when selecting a from-only range', () => {
    const onChange = vi.fn();
    render(<DateRangePicker onChange={onChange} />);

    fireEvent.click(screen.getByTestId('select-from-only'));

    expect(onChange).toHaveBeenCalledWith({ from: new Date('2024-02-10'), to: undefined });
    expect(screen.getByText('Feb 10, 2024')).toBeInTheDocument();
  });

  it('does not throw when onChange is omitted', () => {
    render(<DateRangePicker />);
    expect(() => fireEvent.click(screen.getByTestId('select-range'))).not.toThrow();
    expect(screen.getByText(/Jan 01, 2024/)).toBeInTheDocument();
  });

  it('reverts to the placeholder when selection is cleared', () => {
    const value = { from: new Date('2024-01-01T00:00:00'), to: new Date('2024-01-31T00:00:00') };
    render(<DateRangePicker value={value} />);
    expect(screen.getByText(/Jan 01, 2024/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('select-undefined'));
    expect(screen.getByText('Pick a date range')).toBeInTheDocument();
  });

  it('re-syncs internal state when the value prop changes (useEffect)', () => {
    const { rerender } = render(
      <DateRangePicker value={{ from: new Date('2024-01-01T00:00:00'), to: undefined }} />
    );
    expect(screen.getByText('Jan 01, 2024')).toBeInTheDocument();

    rerender(
      <DateRangePicker
        value={{ from: new Date('2025-12-25T00:00:00'), to: new Date('2025-12-31T00:00:00') }}
      />
    );
    expect(screen.getByText(/Dec 25, 2025/)).toBeInTheDocument();
    expect(screen.getByText(/Dec 31, 2025/)).toBeInTheDocument();
  });

  it('passes defaultMonth from the current value.from', () => {
    const from = new Date('2024-03-15T00:00:00');
    render(<DateRangePicker value={{ from, to: undefined }} />);
    const calendar = screen.getByTestId('calendar');
    expect(calendar).toHaveAttribute('data-default-month', from.toISOString());
  });
});
