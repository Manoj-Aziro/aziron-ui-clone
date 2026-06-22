import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Calendars } from '../calendars';

describe('Calendars', () => {
  it('renders calendar group and items', () => {
    render(
      <Calendars
        calendars={[
          {
            name: 'Work',
            items: ['Planning', 'Standup'],
          },
        ]}
      />
    );

    expect(screen.getByText('Work')).toBeInTheDocument();
    expect(screen.getByText('Planning')).toBeInTheDocument();
    expect(screen.getByText('Standup')).toBeInTheDocument();
  });
});
