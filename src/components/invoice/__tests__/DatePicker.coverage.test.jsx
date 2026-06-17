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
  Button: ({ children, className, variant, disabled }) => (
    <button
      data-testid="button"
      className={className}
      data-variant={variant}
      disabled={disabled}
    >
      {children}
    </button>
  ),
}));

// Stub Calendar: expose props so tests can drive onSelect and exercise the `disabled` predicate.
vi.mock('@/components/ui/calendar', () => ({
  Calendar: ({ onSelect, selected, mode, disabled, initialFocus }) => {
    // Exercise the disabled(date) predicate deterministically.
    const past = disabled?.(new Date('2000-01-01'));
    const future = disabled?.(new Date('3000-01-01'));
    return (
      <div
        data-testid="calendar"
        data-mode={mode}
        data-has-selected={String(!!selected)}
        data-initial-focus={String(!!initialFocus)}
        data-disabled-past={String(past)}
        data-disabled-future={String(future)}
      >
        <button
          data-testid="select-date"
          onClick={() => onSelect?.(new Date('2024-05-20T00:00:00'))}
        >
          select date
        </button>
      </div>
    );
  },
}));

import { DatePicker } from '../DatePicker';

describe('DatePicker', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-17T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the default placeholder when no value is provided', () => {
    render(<DatePicker />);
    expect(screen.getByText('Pick a date')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-icon')).toBeInTheDocument();
  });

  it('renders a custom placeholder', () => {
    render(<DatePicker placeholder="Choose deadline" />);
    expect(screen.getByText('Choose deadline')).toBeInTheDocument();
  });

  it('formats and displays the value when provided', () => {
    render(<DatePicker value={new Date('2024-05-20T00:00:00')} />);
    expect(screen.getByText('May 20, 2024')).toBeInTheDocument();
    // Placeholder must not show.
    expect(screen.queryByText('Pick a date')).not.toBeInTheDocument();
  });

  it('applies muted-foreground class on the trigger when no value', () => {
    render(<DatePicker />);
    const button = screen.getByTestId('button');
    expect(button.className).toContain('text-muted-foreground');
  });

  it('does not apply muted-foreground class when a value is set', () => {
    render(<DatePicker value={new Date('2024-05-20T00:00:00')} />);
    const button = screen.getByTestId('button');
    expect(button.className).not.toContain('text-muted-foreground');
  });

  it('merges a custom className onto the trigger button', () => {
    render(<DatePicker className="my-trigger" />);
    const button = screen.getByTestId('button');
    expect(button.className).toContain('my-trigger');
    expect(button.className).toContain('w-[200px]');
    expect(button).toHaveAttribute('data-variant', 'outline');
  });

  it('passes single mode and initialFocus to the Calendar', () => {
    render(<DatePicker />);
    const calendar = screen.getByTestId('calendar');
    expect(calendar).toHaveAttribute('data-mode', 'single');
    expect(calendar).toHaveAttribute('data-initial-focus', 'true');
  });

  it('marks the calendar selected when a value is present', () => {
    render(<DatePicker value={new Date('2024-05-20T00:00:00')} />);
    expect(screen.getByTestId('calendar')).toHaveAttribute('data-has-selected', 'true');
  });

  it('uses the default predicate that blocks future dates when not disabled', () => {
    render(<DatePicker />);
    const calendar = screen.getByTestId('calendar');
    // System time is 2026-06-17; past allowed, far-future blocked.
    expect(calendar).toHaveAttribute('data-disabled-past', 'false');
    expect(calendar).toHaveAttribute('data-disabled-future', 'true');
  });

  it('forwards onChange to the Calendar onSelect handler', () => {
    const onChange = vi.fn();
    render(<DatePicker onChange={onChange} />);
    fireEvent.click(screen.getByTestId('select-date'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(new Date('2024-05-20T00:00:00'));
  });

  it('does not throw when onChange is omitted and a date is selected', () => {
    render(<DatePicker />);
    expect(() => fireEvent.click(screen.getByTestId('select-date'))).not.toThrow();
  });

  it('disables the trigger and makes every date disabled when disabled === true', () => {
    render(<DatePicker disabled />);
    const button = screen.getByTestId('button');
    expect(button).toBeDisabled();
    const calendar = screen.getByTestId('calendar');
    // calendarDisabled === () => true, so both past and future are disabled.
    expect(calendar).toHaveAttribute('data-disabled-past', 'true');
    expect(calendar).toHaveAttribute('data-disabled-future', 'true');
  });

  it('uses a custom disabled predicate function when one is provided', () => {
    // disabled is a function (not strictly true) so the trigger stays enabled
    // and the predicate is passed straight through to the Calendar.
    const predicate = (date) => date.getUTCFullYear() === 2000;
    render(<DatePicker disabled={predicate} />);
    const button = screen.getByTestId('button');
    expect(button).not.toBeDisabled();
    const calendar = screen.getByTestId('calendar');
    expect(calendar).toHaveAttribute('data-disabled-past', 'true'); // year 2000
    expect(calendar).toHaveAttribute('data-disabled-future', 'false'); // year 3000
  });

  it('treats a falsy non-true disabled value as the default future-blocking predicate', () => {
    render(<DatePicker disabled={false} />);
    const button = screen.getByTestId('button');
    expect(button).not.toBeDisabled();
    const calendar = screen.getByTestId('calendar');
    expect(calendar).toHaveAttribute('data-disabled-past', 'false');
    expect(calendar).toHaveAttribute('data-disabled-future', 'true');
  });
});
