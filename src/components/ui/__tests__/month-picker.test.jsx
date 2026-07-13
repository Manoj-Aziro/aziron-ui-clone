import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MonthPicker, MONTHS } from '../month-picker';

describe('MonthPicker', () => {
  it('exports MONTHS array', () => {
    expect(MONTHS).toHaveLength(12);
    expect(MONTHS[0]).toBe('Jan');
  });

  it('renders placeholder when no value', () => {
    render(<MonthPicker placeholder="Pick a month" />);
    expect(screen.getByText('Pick a month')).toBeInTheDocument();
  });

  it('renders formatted value', () => {
    render(<MonthPicker value={new Date(2024, 2, 1)} />);
    expect(screen.getByText('March 2024')).toBeInTheDocument();
  });

  it('opens grid and selects a month', () => {
    const onChange = vi.fn();
    render(<MonthPicker value={new Date(2024, 0, 1)} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /January 2024/i }));
    // grid month button "Mar"
    fireEvent.click(screen.getByText('Mar'));
    expect(onChange).toHaveBeenCalled();
    const arg = onChange.mock.calls[0][0];
    expect(arg.getMonth()).toBe(2);
  });

  it('navigates years via prev/next buttons', () => {
    render(<MonthPicker value={new Date(2024, 0, 1)} />);
    fireEvent.click(screen.getByRole('button', { name: /January 2024/i }));
    expect(screen.getByText('2024')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Next year'));
    expect(screen.getByText('2025')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Previous year'));
    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  it('respects min/max dates disabling year nav and months', () => {
    const onChange = vi.fn();
    render(
      <MonthPicker
        value={new Date(2024, 5, 1)}
        minDate={new Date(2024, 0, 1)}
        maxDate={new Date(2024, 11, 1)}
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /June 2024/i }));
    // Prev/Next year disabled at boundary year
    expect(screen.getByLabelText('Previous year')).toBeDisabled();
    expect(screen.getByLabelText('Next year')).toBeDisabled();
    // Selecting a disabled month does nothing — but all 2024 months are in range
    fireEvent.click(screen.getByText('Jan'));
    expect(onChange).toHaveBeenCalled();
  });

  it('does not throw when disabled', () => {
    render(<MonthPicker disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('forwards refs', () => {
    const ref = createRef();
    render(<MonthPicker ref={ref} />);
    expect(ref.current).toBeTruthy();
  });
});
