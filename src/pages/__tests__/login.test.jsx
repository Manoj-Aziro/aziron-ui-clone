import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Login from '../Login';
import { POST_AUTH_REDIRECT_STORAGE_KEY } from '@/utils/authRedirect';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  location: { search: '', state: null },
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
        <button onClick={() => props.onBlur({ target: { name: 'username' } })}>Blur</button>
        <button onClick={() => props.onSSOLogin()}>SSO</button>
        <div data-testid="form-error">{props.formError}</div>
        <div data-testid="is-valid">{String(props.isValid)}</div>
      </div>
    );
  },
}));

vi.mock('@/constants', () => ({
  MS_OAUTH_STATE_STORAGE_KEY: 'ms_oauth_state',
  VS_CODE_REDIRECT_DELAY_MS: 50,
}));

vi.mock('@/assets/gif/aziron-logo.gif', () => ({ default: 'logo.gif' }));

const MICROSOFT_ENV_KEYS = [
  'VITE_MICROSOFT_CLIENT_ID',
  'VITE_MICROSOFT_TENANT_ID',
  'VITE_MICROSOFT_SCOPE',
];

const setEnv = (env) => {
  vi.unstubAllEnvs();
  for (const key of MICROSOFT_ENV_KEYS) {
    vi.stubEnv(key, '');
  }
  for (const [key, value] of Object.entries(env)) {
    vi.stubEnv(key, value);
  }
};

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
    mocks.location.state = null;
    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: 'final-token' });
    mocks.extractRedirectUriFromSearch.mockReturnValue(null);

    setEnv({
      VITE_MICROSOFT_CLIENT_ID: 'client-id',
      VITE_MICROSOFT_TENANT_ID: 'tenant-1',
      VITE_MICROSOFT_SCOPE: 'openid profile',
    });

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { origin: 'http://localhost:5173', href: 'http://localhost:5173/login' },
    });

    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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

  it('returns sso users to the route captured in oauth state', async () => {
    const state = window.btoa(
      JSON.stringify({
        nonce: 'nonce-1',
        vscode: false,
        returnTo: '/profile/insurance?cycle=2026#family',
      })
    );
    mocks.location.search = `?code=code-2&state=${encodeURIComponent(state)}`;
    window.sessionStorage.setItem('ms_oauth_state', state);
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ token: 'token-result' }),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.ssoThunk).toHaveBeenCalledWith('code-2');
      expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance?cycle=2026#family', {
        replace: true,
      });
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

  it('returns password login users to the protected route from router state', async () => {
    const user = userEvent.setup();
    mocks.location.state = {
      from: {
        pathname: '/profile/insurance',
        search: '?cycle=2026',
        hash: '#family',
      },
    };
    mocks.dispatch.mockResolvedValue({ type: 'auth/login/fulfilled' });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance?cycle=2026#family', {
        replace: true,
      });
    });
  });

  it('returns password login users to the protected route from session storage', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(
      POST_AUTH_REDIRECT_STORAGE_KEY,
      '/profile/insurance?cycle=2026#family'
    );
    mocks.dispatch.mockResolvedValue({ type: 'auth/login/fulfilled' });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance?cycle=2026#family', {
        replace: true,
      });
    });
    expect(window.sessionStorage.getItem(POST_AUTH_REDIRECT_STORAGE_KEY)).toBeNull();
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

  it('does not navigate when the form has validation errors', async () => {
    const user = userEvent.setup();

    render(<Login />);

    // submit without entering valid values → validation errors block dispatch
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(mocks.loginThunk).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('sets a generic form error when the login dispatch throws', async () => {
    const user = userEvent.setup();
    mocks.dispatch.mockRejectedValue(new Error('network down'));

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(screen.getByTestId('form-error')).toHaveTextContent('network down');
    });
  });

  it('marks fields as touched on blur', async () => {
    const user = userEvent.setup();

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Blur' }));

    await waitFor(() => {
      const lastProps = mocks.LoginForm.mock.calls.at(-1)[0];
      expect(lastProps.touched.username).toBe(true);
    });
  });

  it('starts Microsoft SSO and stores oauth state', async () => {
    const user = userEvent.setup();

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'SSO' }));

    expect(window.sessionStorage.getItem('ms_oauth_state')).toBeTruthy();
    expect(window.location.href).toContain('login.microsoftonline.com');
    expect(window.location.href).toContain('response_type=code');
  });

  it('starts Microsoft SSO with a safe app return path in oauth state', async () => {
    const user = userEvent.setup();
    mocks.location.state = {
      from: {
        pathname: '/profile/insurance',
        search: '?cycle=2026',
        hash: '#family',
      },
    };

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'SSO' }));

    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(false);
    expect(decoded.returnTo).toBe('/profile/insurance?cycle=2026#family');
  });

  it('starts Microsoft SSO with the stored app return path when router state is missing', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(
      POST_AUTH_REDIRECT_STORAGE_KEY,
      '/profile/insurance?cycle=2026#family'
    );

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'SSO' }));

    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(false);
    expect(decoded.returnTo).toBe('/profile/insurance?cycle=2026#family');
  });

  it('starts Microsoft SSO with a vscode redirect candidate', async () => {
    const user = userEvent.setup();
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://app/cb');

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'SSO' }));

    expect(window.location.href).toContain('login.microsoftonline.com');
    // state stored should encode the vscode redirect candidate
    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(true);
    expect(decoded.redirectUri).toBe('vscode://app/cb');
    expect(decoded.returnTo).toBeUndefined();
  });

  it('shows a vscode finishing-sign-in spinner while processing the code', () => {
    const state = window.btoa(JSON.stringify({ vscode: true, redirectUri: 'vscode://app' }));
    mocks.location.search = `?code=vs-code&state=${state}`;
    window.sessionStorage.setItem('ms_oauth_state', state);
    // dispatch returns a never-resolving unwrap so vscodeDone stays false
    mocks.dispatch.mockReturnValue({ unwrap: () => new Promise(() => {}) });

    render(<Login />);

    expect(screen.getByText('Finishing sign-in...')).toBeInTheDocument();
  });

  it('completes the vscode oauth flow and shows the success UI with open button', async () => {
    vi.useFakeTimers();
    try {
      const state = window.btoa(JSON.stringify({ vscode: true, redirectUri: 'vscode://app/cb' }));
      mocks.location.search = `?code=vs-code&state=${state}`;
      window.sessionStorage.setItem('ms_oauth_state', state);
      mocks.dispatch.mockReturnValue({
        unwrap: () => Promise.resolve({ token: 'vs-token' }),
      });

      render(<Login />);

      await vi.waitFor(() => {
        expect(screen.getByText('Signed in to FusionX')).toBeInTheDocument();
      });

      screen.getByRole('button', { name: 'Open VS Code' }).click();
      expect(window.location.href).toBe('vscode://app/cb?token=final-token');
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles a vscode oauth rejection with the error message', async () => {
    const state = window.btoa(JSON.stringify({ vscode: true, redirectUri: 'vscode://app' }));
    mocks.location.search = `?code=vs-code&state=${state}`;
    window.sessionStorage.setItem('ms_oauth_state', state);
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.reject(new Error('sso boom')),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sso boom');
      expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true });
    });
  });

  it('treats an undecodable state as a non-vscode flow', async () => {
    mocks.location.search = '?code=plain&state=%%%not-base64%%%';
    window.sessionStorage.setItem('ms_oauth_state', '%%%not-base64%%%');
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ token: 'tk' }),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
  });
});
