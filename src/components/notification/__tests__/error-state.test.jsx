import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  NotificationFetchErrorState,
  NotificationFetchErrorBanner,
} from '../error-state';

describe('NotificationFetchErrorState', () => {
  it('renders title, message and triggers retry on click', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <NotificationFetchErrorState
        title="Failed"
        message="Could not load"
        retryLabel="Try again"
        onRetry={onRetry}
      />
    );

    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('Could not load')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('NotificationFetchErrorBanner', () => {
  it('renders banner message and triggers retry on click', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <NotificationFetchErrorBanner
        message="Something broke"
        retryLabel="Retry"
        onRetry={onRetry}
      />
    );

    expect(screen.getByText('Something broke')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
