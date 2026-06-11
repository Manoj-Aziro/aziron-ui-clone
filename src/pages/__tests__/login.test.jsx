import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Login from '../Login';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  location: { search: '' },
  toastError: vi.fn(),
  useAuth: vi.fn(),
  loginThunk: vi.fn((payload) => ({ type: 'auth/login', payload })),
  ssoThunk: vi.fn((code) => ({ type: 'auth/ssoLogin', payload: code })),
  extractRedirectUriFromSearch: vi.fn(),
  LoginForm: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('react-router-dom', () => ({
  useLocation: () => mocks.location,
  useNavigate: () => mocks.navigate,
  Navigate: ({ to, replace }) => (
    <div data-testid="navigate" data-to={to} data-replace={String(replace)} />
  ),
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
  login: Object.assign((payload) => mocks.loginThunk(payload), {
    fulfilled: {
      match: (action) => action?.type === 'auth/login/fulfilled',
    },
  }),
  ssoLogin: (code) => mocks.ssoThunk(code),
}));

vi.mock('@/utils/oauth', () => ({
  buildVscodeCallbackUrl: (uri, token) => `${uri}?token=${token}`,
  extractRedirectUriFromSearch: (...args) => mocks.extractRedirectUriFromSearch(...args),
  getVscodeCallbackUri: () => 'vscode://default/callback',
  isVscodeRedirect: (candidate) => Boolean(candidate?.startsWith('vscode://')),
}));

vi.mock('@/components/ui/spinner', () => ({
  Spinner: () => <div data-testid="spinner" />,
}));

vi.mock('@/components/login-form', () => ({
  LoginForm: (props) => {
    mocks.LoginForm(props);
    return (
      <div>
        <button onClick={(e) => props.onSubmit({ ...e, preventDefault: vi.fn() })}>Submit</button>
        <button onClick={() => props.onChange({ target: { name: 'username', value: 'john_doe' } })}>
          Username
        </button>
        <button onClick={() => props.onChange({ target: { name: 'password', value: 'secret' } })}>
          Password
        </button>
        <div data-testid="form-error">{props.formError}</div>
      </div>
    );
  },
}));

vi.mock('@/constants', () => ({
  MS_OAUTH_STATE_STORAGE_KEY: 'ms_oauth_state',
  VS_CODE_REDIRECT_DELAY_MS: 50,
}));

vi.mock('@/assets/gif/aziron-logo.gif', () => ({ default: 'logo.gif' }));

describe('Login page', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.navigate.mockReset();
    mocks.toastError.mockReset();
    mocks.loginThunk.mockClear();
    mocks.ssoThunk.mockClear();
    mocks.LoginForm.mockClear();
    mocks.extractRedirectUriFromSearch.mockReset();
    mocks.location.search = '';
    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: 'final-token' });
    mocks.extractRedirectUriFromSearch.mockReturnValue(null);

    Object.defineProperty(import.meta, 'env', {
      value: {
        VITE_MICROSOFT_CLIENT_ID: 'client-id',
        VITE_MICROSOFT_TENANT_ID: 'tenant-1',
        VITE_MICROSOFT_SCOPE: 'openid profile',
      },
      configurable: true,
    });

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { origin: 'http://localhost:5173', href: 'http://localhost:5173/login' },
    });

    window.sessionStorage.clear();
  });

  it('redirects authenticated users to dashboard when no oauth code exists', () => {
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 't' });

    render(<Login />);

    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/dashboard');
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-replace', 'true');
  });

  it('handles invalid oauth state and navigates back to login', async () => {
    mocks.location.search = '?code=abc123&state=wrong';
    window.sessionStorage.setItem('ms_oauth_state', 'expected');

    render(<Login />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Authentication failed: Invalid OAuth state. Please try signing in again.'
      );
      expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true });
    });
  });

  it('handles successful oauth login for normal web flow', async () => {
    mocks.location.search = '?code=code-1&state=state-ok';
    window.sessionStorage.setItem('ms_oauth_state', 'state-ok');
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ token: 'token-result' }),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.ssoThunk).toHaveBeenCalledWith('code-1');
      expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
  });

  it('validates form and dispatches login thunk', async () => {
    const user = userEvent.setup();
    mocks.dispatch.mockResolvedValue({ type: 'auth/login/fulfilled' });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(mocks.loginThunk).toHaveBeenCalledWith({ username: 'john_doe', password: 'secret' });
      expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
  });

  it('sets form error when login is rejected', async () => {
    const user = userEvent.setup();
    mocks.dispatch.mockResolvedValue({
      type: 'auth/login/rejected',
      payload: 'invalid credentials',
    });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(screen.getByTestId('form-error')).toHaveTextContent('invalid credentials');
    });
  });
});
