import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DatePicker } from '../date-picker';

vi.mock('@/components/ui/calendar', () => ({
  Calendar: (props) => <div data-testid="calendar-mock" {...props} />,
}));

describe('DatePicker', () => {
  it('renders calendar widget', () => {
    render(<DatePicker />);

    expect(screen.getByTestId('calendar-mock')).toBeInTheDocument();
  });
});
