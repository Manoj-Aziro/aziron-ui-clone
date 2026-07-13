import { createRef } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// lucide icons -> tiny stubs
vi.mock('lucide-react', () => ({
  CalendarIcon: (props) => <svg data-testid="calendar-icon" {...props} />,
  ChevronLeftIcon: (props) => <svg data-testid="chevron-left" {...props} />,
  ChevronRightIcon: (props) => <svg data-testid="chevron-right" {...props} />,
}));

// Keep the popover content always rendered so the month grid and year nav
// (and all their callbacks) are reachable without dealing with the Radix
// portal/jsdom open-state machinery.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open, onOpenChange }) => (
    <div data-testid="popover" data-open={String(open)}>
      <button data-testid="open-change" onClick={() => onOpenChange?.(true)}>
        open-change
      </button>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children, className, align, sideOffset }) => (
    <div
      data-testid="popover-content"
      className={className}
      data-align={align}
      data-side-offset={String(sideOffset)}
    >
      {children}
    </div>
  ),
}));

// Button -> simple button that forwards ref + disabled + className so the
// trigger branches (placeholder vs value, muted-foreground class) are testable.
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, variant, disabled, ref }) => (
    <button
      ref={ref}
      data-testid="trigger-button"
      className={className}
      data-variant={variant}
      disabled={disabled}
    >
      {children}
    </button>
  ),
  buttonVariants: ({ variant, size } = {}) => `btn-${variant}-${size}`,
}));

import { MonthPicker, MONTHS } from '../month-picker';

const getMonthButton = (name) => {
  const content = screen.getByTestId('popover-content');
  return within(content).getByRole('button', { name });
};

describe('MONTHS export', () => {
  it('lists the 12 abbreviated months in order', () => {
    expect(MONTHS).toHaveLength(12);
    expect(MONTHS[0]).toBe('Jan');
    expect(MONTHS[11]).toBe('Dec');
  });
});

describe('MonthPicker trigger', () => {
  it('renders the default placeholder and calendar icon when no value', () => {
    render(<MonthPicker />);
    expect(screen.getByText('Pick a month')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-icon')).toBeInTheDocument();
    expect(screen.getByTestId('trigger-button').className).toContain('text-muted-foreground');
  });

  it('renders a custom placeholder', () => {
    render(<MonthPicker placeholder="Choose month" />);
    expect(screen.getByText('Choose month')).toBeInTheDocument();
  });

  it('formats and displays the value as "MMMM yyyy"', () => {
    render(<MonthPicker value={new Date(2024, 4, 15)} />);
    expect(screen.getByText('May 2024')).toBeInTheDocument();
    expect(screen.queryByText('Pick a month')).not.toBeInTheDocument();
    expect(screen.getByTestId('trigger-button').className).not.toContain('text-muted-foreground');
  });

  it('passes the disabled prop to the trigger button', () => {
    render(<MonthPicker disabled />);
    expect(screen.getByTestId('trigger-button')).toBeDisabled();
  });

  it('renders without throwing when a ref is provided', () => {
    const ref = createRef();
    render(<MonthPicker ref={ref} />);
    expect(screen.getByTestId('trigger-button')).toBeInTheDocument();
    expect(ref).toBeDefined();
  });

  it('applies a custom className and forwards align/sideOffset to content', () => {
    render(<MonthPicker className="custom-cls" align="end" sideOffset={12} />);
    expect(screen.getByTestId('trigger-button').className).toContain('custom-cls');
    const content = screen.getByTestId('popover-content');
    expect(content).toHaveAttribute('data-align', 'end');
    expect(content).toHaveAttribute('data-side-offset', '12');
  });
});

describe('MonthPicker grid + year header', () => {
  it('renders all 12 month buttons and the current year', () => {
    render(<MonthPicker value={new Date(2024, 0, 1)} />);
    MONTHS.forEach((m) => {
      expect(getMonthButton(m)).toBeInTheDocument();
    });
    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  it('defaults the displayed year to the current year when no value', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2030, 2, 10));
    render(<MonthPicker />);
    expect(screen.getByText('2030')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('marks the selected month with the primary styling', () => {
    render(<MonthPicker value={new Date(2024, 4, 1)} />);
    const may = getMonthButton('May');
    expect(may.className).toContain('bg-primary');
    const jan = getMonthButton('Jan');
    expect(jan.className).not.toContain('bg-primary');
    expect(jan.className).toContain('hover:bg-accent');
  });

  it('navigates to the previous year', () => {
    render(<MonthPicker value={new Date(2024, 4, 1)} />);
    fireEvent.click(screen.getByLabelText('Previous year'));
    expect(screen.getByText('2023')).toBeInTheDocument();
  });

  it('navigates to the next year', () => {
    render(<MonthPicker value={new Date(2024, 4, 1)} />);
    fireEvent.click(screen.getByLabelText('Next year'));
    expect(screen.getByText('2025')).toBeInTheDocument();
  });
});

describe('MonthPicker selection', () => {
  it('calls onChange with the start of the selected month', () => {
    const onChange = vi.fn();
    render(<MonthPicker value={new Date(2024, 0, 15)} onChange={onChange} />);
    fireEvent.click(getMonthButton('Jul'));
    expect(onChange).toHaveBeenCalledTimes(1);
    const arg = onChange.mock.calls[0][0];
    expect(arg).toBeInstanceOf(Date);
    expect(arg.getFullYear()).toBe(2024);
    expect(arg.getMonth()).toBe(6);
    expect(arg.getDate()).toBe(1);
  });

  it('does not throw when onChange is omitted', () => {
    render(<MonthPicker value={new Date(2024, 0, 15)} />);
    expect(() => fireEvent.click(getMonthButton('Mar'))).not.toThrow();
  });
});

describe('MonthPicker min/max constraints', () => {
  it('disables months before minDate and after maxDate within the year', () => {
    const onChange = vi.fn();
    render(
      <MonthPicker
        value={new Date(2024, 5, 1)}
        onChange={onChange}
        minDate={new Date(2024, 3, 1)}
        maxDate={new Date(2024, 8, 1)}
      />
    );
    expect(getMonthButton('Jan')).toBeDisabled();
    expect(getMonthButton('Mar')).toBeDisabled();
    expect(getMonthButton('Oct')).toBeDisabled();
    expect(getMonthButton('Dec')).toBeDisabled();
    expect(getMonthButton('May')).not.toBeDisabled();
    expect(getMonthButton('Sep')).not.toBeDisabled();

    fireEvent.click(getMonthButton('Jan'));
    expect(onChange).not.toHaveBeenCalled();
    expect(getMonthButton('Jan').className).toContain('text-muted-foreground');
  });

  it('disables prev-year navigation at the minDate year boundary', () => {
    render(<MonthPicker value={new Date(2024, 5, 1)} minDate={new Date(2024, 0, 1)} />);
    const prev = screen.getByLabelText('Previous year');
    expect(prev).toBeDisabled();
    expect(prev.className).toContain('pointer-events-none');
    fireEvent.click(prev);
    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  it('disables next-year navigation at the maxDate year boundary', () => {
    render(<MonthPicker value={new Date(2024, 5, 1)} maxDate={new Date(2024, 11, 1)} />);
    const next = screen.getByLabelText('Next year');
    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  it('allows prev-year navigation when before the minDate year boundary', () => {
    render(<MonthPicker value={new Date(2025, 5, 1)} minDate={new Date(2024, 0, 1)} />);
    const prev = screen.getByLabelText('Previous year');
    expect(prev).not.toBeDisabled();
    fireEvent.click(prev);
    expect(screen.getByText('2024')).toBeInTheDocument();
  });
});

describe('MonthPicker value sync effect', () => {
  it('updates the displayed year when the value prop changes', () => {
    const { rerender } = render(<MonthPicker value={new Date(2024, 0, 1)} />);
    expect(screen.getByText('2024')).toBeInTheDocument();
    rerender(<MonthPicker value={new Date(2027, 6, 1)} />);
    expect(screen.getByText('2027')).toBeInTheDocument();
  });

  it('does not reset the view year when value becomes undefined', () => {
    const { rerender } = render(<MonthPicker value={new Date(2024, 0, 1)} />);
    expect(screen.getByText('2024')).toBeInTheDocument();
    rerender(<MonthPicker value={undefined} />);
    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  it('opens via onOpenChange callback without error', () => {
    render(<MonthPicker />);
    fireEvent.click(screen.getByTestId('open-change'));
    expect(screen.getByTestId('popover')).toHaveAttribute('data-open', 'true');
  });
});
