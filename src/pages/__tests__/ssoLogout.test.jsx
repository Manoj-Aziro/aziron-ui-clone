import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SsoLogout from '../SsoLogout';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  isAllowedExternalRedirect: vi.fn(),
}));

vi.mock('@/components/ui/spinner', () => ({
  Spinner: () => <div data-testid="spinner" />,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthActions: () => ({ logout: mocks.logout }),
}));

vi.mock('@/utils/oauth', () => ({
  isAllowedExternalRedirect: (...args) => mocks.isAllowedExternalRedirect(...args),
}));

const originalLocation = window.location;

function setSearch(search) {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      ...originalLocation,
      search,
      replace: vi.fn(),
    },
  });
}

describe('SsoLogout page', () => {
  beforeEach(() => {
    mocks.logout.mockReset();
    mocks.isAllowedExternalRedirect.mockReset();
    setSearch('?redirect=http%3A%2F%2F172.30.62.31%3A8888%2F');
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('clears the Aziron session and redirects to the allowlisted app', async () => {
    mocks.isAllowedExternalRedirect.mockReturnValue(true);

    render(<SsoLogout />);

    await waitFor(() => {
      expect(mocks.logout).toHaveBeenCalledTimes(1);
      expect(window.location.replace).toHaveBeenCalledWith('http://172.30.62.31:8888/');
    });
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
  });

  it('shows a not-allowed message when redirect is not allowlisted', () => {
    mocks.isAllowedExternalRedirect.mockReturnValue(false);

    render(<SsoLogout />);

    expect(screen.getByText('Sign-out request not allowed')).toBeInTheDocument();
    expect(mocks.logout).not.toHaveBeenCalled();
    expect(window.location.replace).not.toHaveBeenCalled();
  });
});
