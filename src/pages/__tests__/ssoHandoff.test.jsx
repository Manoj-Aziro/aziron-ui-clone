import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SsoHandoff from '../SsoHandoff';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  auth: { isAuthenticated: false, token: null },
  isAllowedExternalRedirect: vi.fn(),
  buildExternalCallbackUrl: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/components/ui/spinner', () => ({
  Spinner: () => <div data-testid="spinner" />,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@/utils/oauth', () => ({
  isAllowedExternalRedirect: (...args) => mocks.isAllowedExternalRedirect(...args),
  buildExternalCallbackUrl: (...args) => mocks.buildExternalCallbackUrl(...args),
}));

const originalLocation = window.location;

function setSearch(search) {
  // jsdom location is read-only for some props; replace with a writable stub
  delete window.location;
  window.location = {
    ...originalLocation,
    search,
    replace: vi.fn(),
  };
}

describe('SsoHandoff page', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.auth = { isAuthenticated: false, token: null };
    mocks.isAllowedExternalRedirect.mockReset();
    mocks.buildExternalCallbackUrl.mockReset();
    setSearch('?redirect=https://app.example.com/cb');
  });

  afterEach(() => {
    window.location = originalLocation;
  });

  it('shows a not-allowed message when redirect is not allowlisted', () => {
    mocks.isAllowedExternalRedirect.mockReturnValue(false);

    render(<SsoHandoff />);

    expect(screen.getByText('Sign-in request not allowed')).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('redirects authenticated users back to the requesting app', async () => {
    mocks.isAllowedExternalRedirect.mockReturnValue(true);
    mocks.buildExternalCallbackUrl.mockReturnValue('https://app.example.com/cb?token=t');
    mocks.auth = { isAuthenticated: true, token: 'tok-1' };

    render(<SsoHandoff />);

    await waitFor(() => {
      expect(window.location.replace).toHaveBeenCalledWith(
        'https://app.example.com/cb?token=t'
      );
    });
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
  });

  it('routes unauthenticated users to the login page', async () => {
    mocks.isAllowedExternalRedirect.mockReturnValue(true);
    mocks.auth = { isAuthenticated: false, token: null };

    render(<SsoHandoff />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true });
    });
  });
});
