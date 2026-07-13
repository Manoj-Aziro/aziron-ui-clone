import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Home from '../Home';

const mocks = vi.hoisted(() => ({
  useAppSelector: vi.fn(),
  formatStatus: vi.fn((status) => `Status(${status})`),
}));

vi.mock('@/components/CounterControls', () => ({
  default: () => <div data-testid="counter-controls">Counter Controls</div>,
}));

vi.mock('@/constants', () => ({
  APP_NAME: 'Aziron UI',
  APP_DESCRIPTION: 'A productivity platform',
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({
      counter: mocks.useAppSelector(),
    }),
}));

vi.mock('@/utils', () => ({
  formatStatus: (status) => mocks.formatStatus(status),
}));

describe('Home page', () => {
  it('renders app metadata, counter value, formatted status and controls without error text', () => {
    mocks.useAppSelector.mockReturnValueOnce({ value: 7, status: 'idle', error: null });

    render(<Home />);

    expect(screen.getByText('Welcome to')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aziron UI' })).toBeInTheDocument();
    expect(screen.getByText('A productivity platform')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Counter' })).toBeInTheDocument();
    expect(screen.getByText('Value: 7')).toBeInTheDocument();
    expect(screen.getByText('Status(idle)')).toBeInTheDocument();
    expect(screen.queryByText(/—/)).not.toBeInTheDocument();
    expect(screen.getByTestId('counter-controls')).toBeInTheDocument();
    expect(mocks.formatStatus).toHaveBeenCalledWith('idle');
  });

  it('renders error inline when present in counter state', () => {
    mocks.useAppSelector.mockReturnValueOnce({
      value: 0,
      status: 'failed',
      error: 'Request failed',
    });

    render(<Home />);

    expect(screen.getByText('Status(failed)')).toBeInTheDocument();
    expect(screen.getByText('— Request failed')).toBeInTheDocument();
    expect(mocks.formatStatus).toHaveBeenCalledWith('failed');
  });
});
