import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';

import CounterControls from '../CounterControls';

const {
  mockDispatch,
  decrementAction,
  incrementAction,
  resetAction,
  fetchCounterThunk,
  decrement,
  increment,
  reset,
  fetchCounterValue,
} = vi.hoisted(() => ({
  mockDispatch: vi.fn(),
  decrementAction: { type: 'counter/decrement' },
  incrementAction: { type: 'counter/increment' },
  resetAction: { type: 'counter/reset' },
  fetchCounterThunk: vi.fn(),
  decrement: vi.fn(),
  increment: vi.fn(),
  reset: vi.fn(),
  fetchCounterValue: vi.fn(),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mockDispatch,
}));

vi.mock('@/redux/slices/counterSlice', () => ({
  decrement,
  increment,
  reset,
}));

vi.mock('@/redux/actions/counterActions', () => ({
  fetchCounterValue,
}));

describe('CounterControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    decrement.mockReturnValue(decrementAction);
    increment.mockReturnValue(incrementAction);
    reset.mockReturnValue(resetAction);
    fetchCounterValue.mockReturnValue(fetchCounterThunk);
  });

  it('renders all counter action buttons', () => {
    render(<CounterControls />);

    expect(screen.getByRole('button', { name: 'Decrement' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fetch Random Value' })).toBeInTheDocument();
  });

  it('dispatches decrement action when Decrement is clicked', async () => {
    const user = userEvent.setup();
    render(<CounterControls />);

    await user.click(screen.getByRole('button', { name: 'Decrement' }));

    expect(decrement).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(decrementAction);
  });

  it('dispatches reset action when Reset is clicked', async () => {
    const user = userEvent.setup();
    render(<CounterControls />);

    await user.click(screen.getByRole('button', { name: 'Reset' }));

    expect(reset).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(resetAction);
  });

  it('dispatches increment action when Increment is clicked', async () => {
    const user = userEvent.setup();
    render(<CounterControls />);

    await user.click(screen.getByRole('button', { name: 'Increment' }));

    expect(increment).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(incrementAction);
  });

  it('dispatches fetchCounterValue thunk when Fetch Random Value is clicked', async () => {
    const user = userEvent.setup();
    render(<CounterControls />);

    await user.click(screen.getByRole('button', { name: 'Fetch Random Value' }));

    expect(fetchCounterValue).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(fetchCounterThunk);
  });
});
