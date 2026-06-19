import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  ChevronDown: (props) => <svg data-testid="chevron-down" {...props} />,
}));

// Keep popover content always rendered so the SelectItem buttons are queryable.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open }) => (
    <div data-testid="popover" data-open={String(open)}>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children, className }) => (
    <div data-testid="popover-content" className={className}>
      {children}
    </div>
  ),
}));

import { MonthSelect } from '../MonthSelect';

// The component renders two Select groups. The first is Month, the second Year.
// We disambiguate by querying option buttons by their visible text.

describe('MonthSelect', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Pin the date so default yearEnd is deterministic.
    vi.setSystemTime(new Date('2026-06-17T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders placeholders when value is empty and exposes month options', () => {
    const onSelectionChange = vi.fn();
    render(<MonthSelect value="" onSelectionChange={onSelectionChange} />);

    // Placeholders shown via SelectValue.
    expect(screen.getByText('Month')).toBeInTheDocument();
    expect(screen.getByText('Year')).toBeInTheDocument();

    // All 12 months rendered as option buttons.
    expect(screen.getByRole('button', { name: 'January' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'December' })).toBeInTheDocument();

    // onSelectionChange fires on mount with empty selection.
    expect(onSelectionChange).toHaveBeenCalledWith({ year: '', month: '' });
  });

  it('parses a valid month value and shows the selected month label', () => {
    render(<MonthSelect value="2024-03" />);

    // March selected -> label shown in the month trigger via SelectValue children.
    const monthTrigger = screen.getAllByTestId('popover-trigger')[0];
    expect(within(monthTrigger).getByText('March')).toBeInTheDocument();
    // Year 2024 shown as an option in the year content.
    const yearContent = screen.getAllByTestId('popover-content')[1];
    expect(within(yearContent).getByRole('button', { name: '2024' })).toBeInTheDocument();
  });

  it('treats an invalid value as empty (regex branch)', () => {
    const onSelectionChange = vi.fn();
    render(<MonthSelect value="not-a-month" onSelectionChange={onSelectionChange} />);

    expect(screen.getByText('Month')).toBeInTheDocument();
    expect(screen.getByText('Year')).toBeInTheDocument();
    expect(onSelectionChange).toHaveBeenCalledWith({ year: '', month: '' });
  });

  it('handles undefined value passed to splitMonthValue', () => {
    render(<MonthSelect />);
    expect(screen.getByText('Month')).toBeInTheDocument();
    expect(screen.getByText('Year')).toBeInTheDocument();
  });

  it('emits empty string when only a month is chosen (no year yet)', () => {
    const onChange = vi.fn();
    const onSelectionChange = vi.fn();
    render(<MonthSelect value="" onChange={onChange} onSelectionChange={onSelectionChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'April' }));

    // emitMonthValue early-returns with '' since no year selected.
    expect(onChange).toHaveBeenLastCalledWith('');
    // selection change reflects month set, year empty.
    expect(onSelectionChange).toHaveBeenLastCalledWith({ year: '', month: '04' });
  });

  it('emits empty string when only a year is chosen (no month yet)', () => {
    const onChange = vi.fn();
    render(<MonthSelect value="" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '2024' }));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('emits a full YYYY-MM value when both month and year are chosen', () => {
    const onChange = vi.fn();
    const onSelectionChange = vi.fn();
    render(<MonthSelect value="" onChange={onChange} onSelectionChange={onSelectionChange} />);

    // Pick year first.
    fireEvent.click(screen.getByRole('button', { name: '2023' }));
    expect(onChange).toHaveBeenLastCalledWith('');

    // Then pick month -> full value emitted.
    fireEvent.click(screen.getByRole('button', { name: 'July' }));
    expect(onChange).toHaveBeenLastCalledWith('2023-07');
    expect(onSelectionChange).toHaveBeenLastCalledWith({ year: '2023', month: '07' });
  });

  it('emits a full value when month picked first then year', () => {
    const onChange = vi.fn();
    render(<MonthSelect value="" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'February' }));
    expect(onChange).toHaveBeenLastCalledWith('');

    fireEvent.click(screen.getByRole('button', { name: '2025' }));
    expect(onChange).toHaveBeenLastCalledWith('2025-02');
  });

  it('does not throw when onChange/onSelectionChange are omitted', () => {
    render(<MonthSelect value="" />);
    expect(() => {
      fireEvent.click(screen.getByRole('button', { name: 'June' }));
      fireEvent.click(screen.getByRole('button', { name: '2022' }));
    }).not.toThrow();
  });

  it('respects custom yearStart/yearEnd and orders years descending', () => {
    render(<MonthSelect value="" yearStart={2010} yearEnd={2012} />);

    const buttons = screen
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((t) => /^\d{4}$/.test(t));

    expect(buttons).toEqual(['2012', '2011', '2010']);
  });

  it('swaps reversed yearStart/yearEnd via min/max', () => {
    render(<MonthSelect value="" yearStart={2015} yearEnd={2013} />);

    const years = screen
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((t) => /^\d{4}$/.test(t));

    expect(years).toEqual(['2015', '2014', '2013']);
  });

  it('injects a selected year that falls outside the generated range and re-sorts', () => {
    // value year 1999 is outside [2020, 2022], so it should be prepended and sorted.
    render(<MonthSelect value="1999-05" yearStart={2020} yearEnd={2022} />);

    // Scope to the year popover content so we only read option buttons (not the trigger value).
    const yearContent = screen.getAllByTestId('popover-content')[1];
    const years = within(yearContent)
      .getAllByRole('button')
      .map((b) => b.textContent);

    expect(years).toEqual(['2022', '2021', '2020', '1999']);
  });

  it('applies invalid styling classes to triggers', () => {
    render(<MonthSelect value="" invalid />);
    const triggers = screen
      .getAllByRole('button')
      .filter((b) => b.className.includes('border-red-500'));
    expect(triggers.length).toBe(2);
  });

  it('applies custom className to the wrapper grid', () => {
    const { container } = render(<MonthSelect value="" className="custom-grid" />);
    const wrapper = container.querySelector('.custom-grid');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveClass('grid', 'grid-cols-2', 'gap-2');
  });

  it('disables both selects when disabled is true', () => {
    render(<MonthSelect value="" disabled />);
    // Triggers are the disabled buttons (options are inside content; triggers carry disabled).
    const disabledButtons = screen.getAllByRole('button').filter((b) => b.disabled);
    // The two trigger buttons should be disabled.
    expect(disabledButtons.length).toBeGreaterThanOrEqual(2);
  });

  it('re-syncs internal state when the value prop changes', () => {
    const { rerender } = render(<MonthSelect value="2024-03" />);
    const monthTrigger0 = screen.getAllByTestId('popover-trigger')[0];
    expect(within(monthTrigger0).getByText('March')).toBeInTheDocument();

    rerender(<MonthSelect value="2025-11" />);
    const monthTrigger1 = screen.getAllByTestId('popover-trigger')[0];
    expect(within(monthTrigger1).getByText('November')).toBeInTheDocument();
    const yearTrigger = screen.getAllByTestId('popover-trigger')[1];
    expect(within(yearTrigger).getByText('2025')).toBeInTheDocument();
  });

  it('clears the selected month label when value becomes invalid', () => {
    const { rerender } = render(<MonthSelect value="2024-08" />);
    const monthTriggerBefore = screen.getAllByTestId('popover-trigger')[0];
    expect(within(monthTriggerBefore).getByText('August')).toBeInTheDocument();

    rerender(<MonthSelect value="" />);
    // Placeholder reappears; the trigger no longer shows a month label.
    const monthTrigger = screen.getAllByTestId('popover-trigger')[0];
    expect(within(monthTrigger).getByText('Month')).toBeInTheDocument();
  });
});
