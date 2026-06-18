import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import SsoHandoff from '../SsoHandoff';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  useAuth: vi.fn(),
  isAllowedExternalRedirect: vi.fn(),
  buildExternalCallbackUrl: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock('@/utils/oauth', () => ({
  isAllowedExternalRedirect: (...args) => mocks.isAllowedExternalRedirect(...args),
  buildExternalCallbackUrl: (...args) => mocks.buildExternalCallbackUrl(...args),
}));

vi.mock('@/components/ui/spinner', () => ({
  Spinner: ({ variant }) => <div data-testid="spinner" data-variant={variant} />,
}));

// Replace window.location with a writable stub so we can set `search` (read by
// the component's useMemo) and observe `replace()` calls.
const setLocation = (search) => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: {
      search,
      replace: vi.fn(),
    },
  });
};

describe('SsoHandoff page', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.useAuth.mockReset();
    mocks.isAllowedExternalRedirect.mockReset();
    mocks.buildExternalCallbackUrl.mockReset();

    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: null });
    mocks.isAllowedExternalRedirect.mockReturnValue(false);
    mocks.buildExternalCallbackUrl.mockReturnValue('http://localhost:5173/cb?token=t');
    setLocation('');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows "not allowed" UI and performs no navigation when redirect is disallowed', async () => {
    setLocation('?redirect=https://evil.example.com/cb');
    mocks.isAllowedExternalRedirect.mockReturnValue(false);

    render(<SsoHandoff />);

    expect(screen.getByText('Sign-in request not allowed')).toBeInTheDocument();
    expect(
      screen.getByText('The requested redirect is not an approved Aziron application.')
    ).toBeInTheDocument();
    expect(screen.queryByTestId('spinner')).not.toBeInTheDocument();

    // allowlist gate received the value parsed from window.location.search
    expect(mocks.isAllowedExternalRedirect).toHaveBeenCalledWith(
      'https://evil.example.com/cb'
    );

    // effect returns early — no token handoff, no login redirect
    expect(window.location.replace).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.buildExternalCallbackUrl).not.toHaveBeenCalled();
  });

  it('treats missing redirect param as empty string and shows not-allowed UI', async () => {
    setLocation('?foo=bar');
    mocks.isAllowedExternalRedirect.mockReturnValue(false);

    render(<SsoHandoff />);

    expect(mocks.isAllowedExternalRedirect).toHaveBeenCalledWith('');
    expect(screen.getByText('Sign-in request not allowed')).toBeInTheDocument();
  });

  it('hands the token back to the allowlisted app when authenticated', async () => {
    setLocation('?redirect=http://localhost:5173/auth/callback');
    mocks.isAllowedExternalRedirect.mockReturnValue(true);
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 'abc-token' });
    mocks.buildExternalCallbackUrl.mockReturnValue(
      'http://localhost:5173/auth/callback?token=abc-token'
    );

    render(<SsoHandoff />);

    // spinner UI shown while connecting
    expect(screen.getByTestId('spinner')).toHaveAttribute('data-variant', 'circle');
    expect(screen.getByText('Connecting your Aziron account…')).toBeInTheDocument();

    await waitFor(() => {
      expect(mocks.buildExternalCallbackUrl).toHaveBeenCalledWith(
        'http://localhost:5173/auth/callback',
        'abc-token'
      );
      expect(window.location.replace).toHaveBeenCalledWith(
        'http://localhost:5173/auth/callback?token=abc-token'
      );
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('redirects to /login when allowed but not authenticated', async () => {
    setLocation('?redirect=http://localhost:5173/auth/callback');
    mocks.isAllowedExternalRedirect.mockReturnValue(true);
    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: null });

    render(<SsoHandoff />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true });
    });
    expect(window.location.replace).not.toHaveBeenCalled();
    expect(mocks.buildExternalCallbackUrl).not.toHaveBeenCalled();
  });

  it('redirects to /login when allowed and authenticated but token is missing', async () => {
    setLocation('?redirect=http://localhost:5173/auth/callback');
    mocks.isAllowedExternalRedirect.mockReturnValue(true);
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: null });

    render(<SsoHandoff />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true });
    });
    expect(window.location.replace).not.toHaveBeenCalled();
  });
});
