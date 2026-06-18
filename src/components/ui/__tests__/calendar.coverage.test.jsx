import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, expect, it } from 'vitest';

import { Calendar, CalendarDayButton } from '@/components/ui/calendar';

// We render the REAL react-day-picker so that all the custom render
// functions wired into `components` (Root, Chevron, DayButton, WeekNumber)
// and the `formatters` are actually invoked, plus all the classNames
// builders run. This drives the bulk of calendar.jsx's statements.

// A fixed month so the grid is deterministic.
const FIXED_MONTH = new Date(2024, 0, 15); // Jan 2024

describe('Calendar', () => {
  it('renders the calendar root with default props', () => {
    render(<Calendar defaultMonth={FIXED_MONTH} />);

    // Root render fn -> div[data-slot="calendar"]
    const root = document.querySelector('[data-slot="calendar"]');
    expect(root).toBeInTheDocument();

    // weekdays / grid present
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('renders nav chevrons (left + right orientation branches)', () => {
    render(<Calendar defaultMonth={FIXED_MONTH} />);

    // Previous / Next nav buttons exist; their Chevron render fn covers the
    // left + right orientation branches.
    const prev = screen.getByRole('button', { name: /previous/i });
    const next = screen.getByRole('button', { name: /next/i });
    expect(prev).toBeInTheDocument();
    expect(next).toBeInTheDocument();

    // SVG chevrons rendered inside the nav buttons.
    expect(prev.querySelector('svg')).toBeTruthy();
    expect(next.querySelector('svg')).toBeTruthy();
  });

  it('navigates to the next month when clicking the next button', () => {
    render(<Calendar defaultMonth={FIXED_MONTH} />);

    expect(screen.getByText(/January 2024/i)).toBeInTheDocument();

    const next = screen.getByRole('button', { name: /next/i });
    fireEvent.click(next);

    expect(screen.getByText(/February 2024/i)).toBeInTheDocument();
  });

  it('renders day buttons via CalendarDayButton and supports selection', () => {
    render(<Calendar mode="single" defaultMonth={FIXED_MONTH} />);

    // Day cells rendered through CalendarDayButton carry a data-day attribute.
    const dayButtons = document.querySelectorAll('[data-day]');
    expect(dayButtons.length).toBeGreaterThan(0);

    // Select a specific day; CalendarDayButton sets data-selected-single.
    const grid = screen.getByRole('grid');
    const day15 = within(grid).getByText('15');
    fireEvent.click(day15);

    const selected = document.querySelector('[data-selected-single="true"]');
    expect(selected).toBeTruthy();
  });

  it('renders with captionLayout="dropdown" exercising the dropdown classNames branch', () => {
    render(
      <Calendar
        defaultMonth={FIXED_MONTH}
        captionLayout="dropdown"
        startMonth={new Date(2023, 0)}
        endMonth={new Date(2025, 11)}
      />
    );

    // dropdown layout renders month/year select comboboxes
    const dropdowns = document.querySelectorAll('select');
    expect(dropdowns.length).toBeGreaterThan(0);

    // The Chevron with no left/right orientation (the ChevronDownIcon default
    // branch) is rendered inside the dropdown UI.
    const root = document.querySelector('[data-slot="calendar"]');
    expect(root).toBeInTheDocument();
  });

  it('uses the custom formatMonthDropdown formatter (short month names)', () => {
    render(
      <Calendar
        defaultMonth={FIXED_MONTH}
        captionLayout="dropdown"
        startMonth={new Date(2024, 0)}
        endMonth={new Date(2024, 11)}
      />
    );

    // The month dropdown options should use short names (e.g. "Jan").
    const monthSelect = document.querySelector('select');
    expect(monthSelect).toBeTruthy();
    const optionText = Array.from(monthSelect.options).map((o) => o.textContent);
    // "Jan" is the short form produced by our formatMonthDropdown formatter.
    expect(optionText).toContain('Jan');
  });

  it('renders week numbers via the custom WeekNumber component', () => {
    render(<Calendar defaultMonth={FIXED_MONTH} showWeekNumber />);

    const grid = screen.getByRole('grid');
    // Week-number cells live in <td> elements rendered by our WeekNumber fn.
    const rowHeaders = within(grid).getAllByRole('rowheader');
    expect(rowHeaders.length).toBeGreaterThan(0);
  });

  it('respects showOutsideDays=false', () => {
    const { rerender } = render(
      <Calendar defaultMonth={FIXED_MONTH} showOutsideDays={false} />
    );
    expect(document.querySelector('[data-slot="calendar"]')).toBeInTheDocument();

    // and the default (true) path
    rerender(<Calendar defaultMonth={FIXED_MONTH} showOutsideDays />);
    expect(document.querySelector('[data-slot="calendar"]')).toBeInTheDocument();
  });

  it('merges custom className, classNames and components overrides', () => {
    render(
      <Calendar
        defaultMonth={FIXED_MONTH}
        className="my-custom-class"
        classNames={{ table: 'overridden-table' }}
        components={{
          // Provide an additional custom component override to hit the spread.
          Footer: () => <div data-testid="custom-footer">footer</div>,
        }}
        footer="hi"
      />
    );

    const root = document.querySelector('[data-slot="calendar"]');
    expect(root.closest('.my-custom-class')).toBeTruthy();
    expect(screen.getByTestId('custom-footer')).toBeInTheDocument();
  });

  it('applies custom formatters merged with defaults', () => {
    render(
      <Calendar
        defaultMonth={FIXED_MONTH}
        formatters={{
          formatCaption: () => 'CUSTOM CAPTION',
        }}
      />
    );
    expect(screen.getByText('CUSTOM CAPTION')).toBeInTheDocument();
  });
});

describe('CalendarDayButton (direct)', () => {
  const baseDay = { date: new Date(2024, 0, 10) };

  it('renders a selected-single button when only selected modifier is set', () => {
    render(
      <CalendarDayButton
        day={baseDay}
        modifiers={{ selected: true, focused: false }}
      >
        10
      </CalendarDayButton>
    );
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('data-selected-single', 'true');
    expect(btn).toHaveAttribute('data-day', baseDay.date.toLocaleDateString());
  });

  it('does not mark selected-single when part of a range', () => {
    render(
      <CalendarDayButton
        day={baseDay}
        modifiers={{ selected: true, range_start: true, focused: false }}
      >
        10
      </CalendarDayButton>
    );
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('data-selected-single', 'false');
    expect(btn).toHaveAttribute('data-range-start', 'true');
  });

  it('focuses the button when modifiers.focused is true', () => {
    render(
      <CalendarDayButton
        day={baseDay}
        modifiers={{ selected: false, focused: true }}
      >
        10
      </CalendarDayButton>
    );
    const btn = screen.getByRole('button');
    expect(btn).toHaveFocus();
  });

  it('renders range middle and end variants', () => {
    const { rerender } = render(
      <CalendarDayButton
        day={baseDay}
        modifiers={{ selected: true, range_middle: true, focused: false }}
      >
        10
      </CalendarDayButton>
    );
    expect(screen.getByRole('button')).toHaveAttribute('data-range-middle', 'true');

    rerender(
      <CalendarDayButton
        day={baseDay}
        modifiers={{ selected: true, range_end: true, focused: false }}
      >
        10
      </CalendarDayButton>
    );
    expect(screen.getByRole('button')).toHaveAttribute('data-range-end', 'true');
  });

  it('forwards a custom className', () => {
    render(
      <CalendarDayButton
        day={baseDay}
        modifiers={{ selected: false, focused: false }}
        className="extra-day-class"
      >
        10
      </CalendarDayButton>
    );
    expect(screen.getByRole('button').className).toContain('extra-day-class');
  });
});
