import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import AuthCallback from '../AuthCallback';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  useAuth: vi.fn(),
  location: { search: '' },
  extractRedirectUriFromSearch: vi.fn(),
  isVscodeRedirect: vi.fn(),
  getVscodeCallbackUri: vi.fn(),
  buildVscodeCallbackUrl: vi.fn(),
  joinBackendUrl: vi.fn((path) => `http://backend${path}`),
  ssoLogin: vi.fn((code) => ({ type: 'auth/ssoLogin', payload: code })),
}));

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (...args) => mocks.joinBackendUrl(...args),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('react-router-dom', () => ({
  useLocation: () => mocks.location,
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock('@/redux/slices/authSlice', () => ({
  ssoLogin: (code) => mocks.ssoLogin(code),
}));

vi.mock('@/utils/oauth', () => ({
  extractRedirectUriFromSearch: (...args) => mocks.extractRedirectUriFromSearch(...args),
  isVscodeRedirect: (...args) => mocks.isVscodeRedirect(...args),
  getVscodeCallbackUri: (...args) => mocks.getVscodeCallbackUri(...args),
  buildVscodeCallbackUrl: (...args) => mocks.buildVscodeCallbackUrl(...args),
}));

vi.mock('@/components/ui/spinner', () => ({
  Spinner: ({ className }) => <div data-testid="spinner" className={className} />,
}));

describe('AuthCallback page', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.navigate.mockReset();
    mocks.toastError.mockReset();
    mocks.extractRedirectUriFromSearch.mockReset();
    mocks.isVscodeRedirect.mockReset();
    mocks.getVscodeCallbackUri.mockReset();
    mocks.buildVscodeCallbackUrl.mockReset();
    mocks.ssoLogin.mockClear();

    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: null });
    mocks.location.search = '';
    mocks.extractRedirectUriFromSearch.mockReturnValue(null);
    mocks.isVscodeRedirect.mockReturnValue(false);
    mocks.getVscodeCallbackUri.mockReturnValue('vscode://fallback');
    mocks.buildVscodeCallbackUrl.mockImplementation((uri, token) => `${uri}?token=${token}`);

    mocks.joinBackendUrl.mockClear();

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: 'http://localhost/auth/callback', replace: vi.fn() },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('handles oauth error and navigates to login', async () => {
    mocks.location.search = '?error=access_denied&error_description=Denied';

    render(<AuthCallback />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Authentication failed: Denied');
      expect(mocks.navigate).toHaveBeenCalledWith('/login');
    });
  });

  it('shows code missing error when no auth code and not authenticated', async () => {
    mocks.location.search = '?foo=bar';

    render(<AuthCallback />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Authentication failed: No authorization code received'
      );
      expect(mocks.navigate).toHaveBeenCalledWith('/login');
    });
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('dispatches sso login when code is present', async () => {
    mocks.location.search = '?code=abc123';

    render(<AuthCallback />);

    await waitFor(() => {
      expect(mocks.ssoLogin).toHaveBeenCalledWith('abc123');
      expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'auth/ssoLogin', payload: 'abc123' });
    });
  });

  it('redirects authenticated non-vscode users to dashboard after delay', async () => {
    vi.useFakeTimers();
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 'token-1' });

    render(<AuthCallback />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(mocks.navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('renders vscode success UI and supports manual open button', async () => {
    const user = userEvent.setup();
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 'token-xyz' });
    mocks.location.search = '?redirect_uri=vscode://myapp';
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://myapp');
    mocks.isVscodeRedirect.mockReturnValue(true);
    mocks.buildVscodeCallbackUrl.mockReturnValue('vscode://myapp?token=token-xyz');

    render(<AuthCallback />);

    expect(screen.getByText('Signed in to FusionX')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open VS Code' }));
    expect(mocks.buildVscodeCallbackUrl).toHaveBeenCalledWith('vscode://myapp', 'token-xyz');
    expect(window.location.href).toBe('vscode://myapp?token=token-xyz');
  });

  it('auto redirects vscode flow after delay exactly once', async () => {
    vi.useFakeTimers();
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 'token-once' });
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://once');
    mocks.isVscodeRedirect.mockReturnValue(true);
    mocks.buildVscodeCallbackUrl.mockReturnValue('vscode://once?token=token-once');

    const { rerender } = render(<AuthCallback />);
    rerender(<AuthCallback />);

    act(() => {
      vi.advanceTimersByTime(800);
    });

    expect(window.location.href).toBe('vscode://once?token=token-once');
    expect(mocks.buildVscodeCallbackUrl).toHaveBeenCalledTimes(1);
  });

  it('treats already-authenticated users with no code as success without erroring', async () => {
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 'tok' });
    mocks.location.search = '?foo=bar';

    render(<AuthCallback />);

    await waitFor(() => {
      expect(screen.getByText('Authenticating...')).toBeInTheDocument();
    });
    expect(mocks.toastError).not.toHaveBeenCalled();
    expect(mocks.ssoLogin).not.toHaveBeenCalled();
  });

  it('hands off to backend for an app-connection oauth state', async () => {
    const stateObj = { p: 'github' };
    const encoded = btoa(JSON.stringify(stateObj)).replace(/\+/g, '-').replace(/\//g, '_');
    const state = `${encoded}.sig`;
    mocks.location.search = `?code=xyz&state=${encodeURIComponent(state)}`;

    render(<AuthCallback />);

    await waitFor(() => {
      expect(mocks.joinBackendUrl).toHaveBeenCalled();
    });
    expect(window.location.replace).toHaveBeenCalled();
    const calledWith = mocks.joinBackendUrl.mock.calls[0][0];
    expect(calledWith).toContain('/api/v1/app-connections/github/callback');
    expect(mocks.ssoLogin).not.toHaveBeenCalled();
  });

  it('falls through to sso login when state is not an app-connect state', async () => {
    mocks.location.search = '?code=plaincode&state=not-a-valid.state';

    render(<AuthCallback />);

    await waitFor(() => {
      expect(mocks.ssoLogin).toHaveBeenCalledWith('plaincode');
    });
    expect(mocks.joinBackendUrl).not.toHaveBeenCalled();
  });

  it('renders the vscode spinner while finishing sign-in when not yet authenticated', () => {
    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: null });
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://pending');
    mocks.isVscodeRedirect.mockReturnValue(true);

    render(<AuthCallback />);

    expect(screen.getByText('Finishing sign-in...')).toBeInTheDocument();
  });

  it('open vscode button does nothing when there is no token', async () => {
    const user = userEvent.setup();
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: null });
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://notoken');
    mocks.isVscodeRedirect.mockReturnValue(true);

    render(<AuthCallback />);

    const initialHref = window.location.href;
    await user.click(screen.getByRole('button', { name: 'Open VS Code' }));

    expect(window.location.href).toBe(initialHref);
  });

  it('uses the fallback vscode callback uri when not a vscode flow', () => {
    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: null });
    mocks.isVscodeRedirect.mockReturnValue(false);

    render(<AuthCallback />);

    expect(mocks.getVscodeCallbackUri).toHaveBeenCalled();
  });
});
