import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DatePicker } from '../DatePicker';

vi.mock('lucide-react', () => ({
  Calendar: (props) => <svg data-testid="icon-calendar" {...props} />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, disabled, className, ...props }) => (
    <button disabled={disabled} className={className} {...props}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div data-testid="popover">{children}</div>,
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

// Render Calendar in a way that lets us call onSelect and exercise `disabled`.
vi.mock('@/components/ui/calendar', () => ({
  Calendar: ({ onSelect, disabled, selected }) => {
    const futureDate = new Date('2999-01-01');
    const pastDate = new Date('2000-01-01');
    const isFn = typeof disabled === 'function';
    return (
      <div data-testid="calendar">
        <span data-testid="selected">{selected ? String(selected) : 'none'}</span>
        <span data-testid="future-disabled">
          {isFn ? String(disabled(futureDate)) : 'n/a'}
        </span>
        <span data-testid="past-disabled">{isFn ? String(disabled(pastDate)) : 'n/a'}</span>
        <button data-testid="select-btn" onClick={() => onSelect && onSelect(pastDate)}>
          select
        </button>
      </div>
    );
  },
}));

describe('DatePicker', () => {
  it('renders placeholder when no value is provided', () => {
    render(<DatePicker onChange={vi.fn()} placeholder="Choose date" />);
    expect(screen.getByText('Choose date')).toBeInTheDocument();
  });

  it('renders the default placeholder when none is supplied', () => {
    render(<DatePicker onChange={vi.fn()} />);
    expect(screen.getByText('Pick a date')).toBeInTheDocument();
  });

  it('formats and displays the selected date value', () => {
    render(<DatePicker value={new Date('2023-05-10T00:00:00')} onChange={vi.fn()} />);
    expect(screen.getByText(/May 10, 2023/)).toBeInTheDocument();
  });

  it('calls onChange when a date is selected from the calendar', () => {
    const onChange = vi.fn();
    render(<DatePicker onChange={onChange} />);
    fireEvent.click(screen.getByTestId('select-btn'));
    expect(onChange).toHaveBeenCalled();
  });

  it('disables future dates by default via the calendar disabled function', () => {
    render(<DatePicker onChange={vi.fn()} />);
    expect(screen.getByTestId('future-disabled')).toHaveTextContent('true');
    expect(screen.getByTestId('past-disabled')).toHaveTextContent('false');
  });

  it('disables everything when disabled prop is true', () => {
    render(<DatePicker onChange={vi.fn()} disabled />);
    // trigger button disabled
    const btn = screen.getByRole('button', { name: /Pick a date/i });
    expect(btn).toBeDisabled();
    // calendar disabled function always returns true
    expect(screen.getByTestId('future-disabled')).toHaveTextContent('true');
    expect(screen.getByTestId('past-disabled')).toHaveTextContent('true');
  });

  it('passes through a custom disabled predicate function', () => {
    const customDisabled = (date) => date.getFullYear() === 2000;
    render(<DatePicker onChange={vi.fn()} disabled={customDisabled} />);
    expect(screen.getByTestId('past-disabled')).toHaveTextContent('true');
    expect(screen.getByTestId('future-disabled')).toHaveTextContent('false');
  });

  it('applies a custom className', () => {
    render(<DatePicker onChange={vi.fn()} className="my-custom" />);
    const btn = screen.getByRole('button', { name: /Pick a date/i });
    expect(btn.className).toContain('my-custom');
  });
});
