import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Calendar, CalendarDayButton } from '../calendar';

const MONTH = new Date(2024, 0, 15);

describe('Calendar', () => {
  it('renders with default props (label caption)', () => {
    const { container } = render(<Calendar defaultMonth={MONTH} />);
    expect(container.querySelector('[data-slot="calendar"]')).toBeTruthy();
  });

  it('renders with dropdown caption layout and week numbers', () => {
    const { container } = render(
      <Calendar
        defaultMonth={MONTH}
        captionLayout="dropdown"
        showWeekNumber
        showOutsideDays={false}
      />
    );
    expect(container.querySelector('[data-slot="calendar"]')).toBeTruthy();
  });

  it('renders in single selection mode and shows day buttons', () => {
    render(<Calendar mode="single" defaultMonth={MONTH} selected={MONTH} onSelect={vi.fn()} />);
    // grid renders day cells
    expect(screen.getAllByRole('gridcell').length).toBeGreaterThan(0);
  });

  it('renders range mode', () => {
    const { container } = render(
      <Calendar
        mode="range"
        defaultMonth={MONTH}
        selected={{ from: new Date(2024, 0, 10), to: new Date(2024, 0, 20) }}
        onSelect={vi.fn()}
      />
    );
    expect(container.querySelector('[data-slot="calendar"]')).toBeTruthy();
  });

  it('accepts custom buttonVariant and className', () => {
    const { container } = render(
      <Calendar defaultMonth={MONTH} buttonVariant="outline" className="my-cal" />
    );
    expect(container.querySelector('.my-cal')).toBeTruthy();
  });
});

describe('CalendarDayButton', () => {
  const day = { date: new Date(2024, 0, 1) };

  it('renders a selected single day', () => {
    render(
      <CalendarDayButton
        day={day}
        modifiers={{ selected: true, focused: false }}
        className="x"
      >
        1
      </CalendarDayButton>
    );
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('renders a focused range-start day', () => {
    render(
      <CalendarDayButton
        day={day}
        modifiers={{ selected: true, focused: true, range_start: true }}
      >
        1
      </CalendarDayButton>
    );
    expect(screen.getByRole('button')).toBeInTheDocument();
  });
});
