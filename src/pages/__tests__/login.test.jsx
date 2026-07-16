import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Login from '../Login';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  location: { pathname: '/login', search: '', hash: '', state: null },
  toastError: vi.fn(),
  useAuth: vi.fn(),
  loginThunk: vi.fn((payload) => ({ type: 'auth/login', payload })),
  ssoThunk: vi.fn((code) => ({ type: 'auth/ssoLogin', payload: code })),
  extractRedirectUriFromSearch: vi.fn(),
  getEditorClientFromSearch: vi.fn(),
  isExplicitEditorAuthRequest: vi.fn(),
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
  normalizeAuthSessionPayload: (payload) => {
    const session =
      payload && typeof payload.data === 'object' && payload.data !== null
        ? payload.data
        : payload || {};
    return {
      user: session.user ?? payload?.user ?? null,
      token:
        session.token ?? session.access_token ?? payload?.token ?? payload?.access_token ?? null,
      refresh_token: session.refresh_token ?? session.refreshToken ?? null,
      expires_at: session.expires_at ?? session.expiresAt ?? null,
    };
  },
  ssoLogin: (code) => mocks.ssoThunk(code),
}));

vi.mock('@/utils/oauth', () => ({
  EDITOR_AUTH_REQUEST_STORAGE_KEY: 'aziron_editor_auth_request',
  buildVscodeCallbackUrl: (uri, token) => `${uri}${uri.includes('?') ? '&' : '?'}token=${token}`,
  extractRedirectUriFromSearch: (...args) => mocks.extractRedirectUriFromSearch(...args),
  getEditorClientFromSearch: (...args) => mocks.getEditorClientFromSearch(...args),
  getEditorClientLabel: (client) => (client === 'pulse' ? 'Aziron Pulse' : 'FusionX'),
  getExternalRedirectAllowlist: () =>
    (import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST || 'http://localhost:5173')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  getVscodeCallbackUri: () => 'vscode://default/callback',
  inferEditorClientFromRedirect: (uri) => (uri?.includes('aziron-pulse-review') ? 'pulse' : ''),
  isAllowedExternalRedirect: (uri) => {
    try {
      return (import.meta.env.VITE_EXTERNAL_REDIRECT_ALLOWLIST || 'http://localhost:5173')
        .split(',')
        .map((value) => value.trim())
        .includes(new URL(uri).origin);
    } catch {
      return false;
    }
  },
  isExplicitEditorAuthRequest: (...args) => mocks.isExplicitEditorAuthRequest(...args),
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
    mocks.getEditorClientFromSearch.mockReset();
    mocks.isExplicitEditorAuthRequest.mockReset();
    mocks.location.pathname = '/login';
    mocks.location.search = '';
    mocks.location.hash = '';
    mocks.location.state = null;
    mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: 'final-token' });
    mocks.extractRedirectUriFromSearch.mockReturnValue(null);
    mocks.getEditorClientFromSearch.mockReturnValue('');
    mocks.isExplicitEditorAuthRequest.mockReturnValue(false);

    setEnv({
      VITE_MICROSOFT_CLIENT_ID: 'client-id',
      VITE_MICROSOFT_TENANT_ID: 'tenant-1',
      VITE_MICROSOFT_SCOPE: 'openid profile',
    });

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: 'http://localhost:5173',
        href: 'http://localhost:5173/login',
        replace: vi.fn(),
      },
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

  it('returns already-authenticated editor sign-ins to VS Code', async () => {
    mocks.extractRedirectUriFromSearch.mockReturnValue(
      'vscode://aziron.aziron-pulse-review/auth/callback?state=s1'
    );
    mocks.useAuth.mockReturnValue({ isAuthenticated: true, token: 'app-token' });

    render(<Login />);

    await screen.findByText('Signed in to Aziron Pulse');
    await waitFor(() => {
      expect(window.location.href).toBe(
        'vscode://aziron.aziron-pulse-review/auth/callback?state=s1&token=app-token'
      );
    });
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

  it('stores the protected-route target from location state and returns to it after password login', async () => {
    const user = userEvent.setup();
    mocks.location.state = {
      from: {
        pathname: '/insurance/overview',
        search: '?tab=claims',
        hash: '#summary',
      },
    };
    mocks.dispatch.mockResolvedValue({ type: 'auth/login/fulfilled' });

    render(<Login />);

    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBe(
      '/insurance/overview?tab=claims#summary'
    );

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/insurance/overview?tab=claims#summary', {
        replace: true,
      });
    });
    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBeNull();
  });

  it('returns Microsoft SSO logins to the stored protected route', async () => {
    mocks.location.search = '?code=code-1&state=state-ok';
    window.sessionStorage.setItem('ms_oauth_state', 'state-ok');
    window.sessionStorage.setItem('aziron_post_auth_redirect', '/insurance/overview');
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ token: 'token-result' }),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/insurance/overview', { replace: true });
    });
    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBeNull();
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

  it('redirects Visitor Management password sign-ins to the visitor app callback', async () => {
    const user = userEvent.setup();
    vi.stubEnv('VITE_EXTERNAL_REDIRECT_ALLOWLIST', 'http://172.30.62.31:8888');
    vi.stubEnv('VITE_VISITOR_APP_URL', 'http://172.30.62.31:8888');
    mocks.dispatch.mockResolvedValue({
      type: 'auth/login/fulfilled',
      payload: {
        token: 'visitor-token',
        user: { groups: ['az_visitor_admin'] },
      },
    });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(window.location.replace).toHaveBeenCalledTimes(1);
    });

    const target = new URL(window.location.replace.mock.calls[0][0]);
    expect(target.origin).toBe('http://172.30.62.31:8888');
    expect(target.pathname).toBe('/auth/callback');
    expect(target.searchParams.get('next')).toBe('/dashboard');
    expect(target.searchParams.get('token')).toBe('visitor-token');
    expect(mocks.navigate).not.toHaveBeenCalledWith('/dashboard', { replace: true });
  });

  it('returns password sign-ins with an editor redirect to VS Code', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('aziron_post_auth_redirect', '/insurance/overview');
    mocks.extractRedirectUriFromSearch.mockReturnValue(
      'vscode://aziron.aziron-pulse-review/auth/callback?state=s2'
    );
    mocks.dispatch.mockResolvedValue({
      type: 'auth/login/fulfilled',
      payload: { token: 'app-token-2' },
    });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(window.location.href).toBe(
        'vscode://aziron.aziron-pulse-review/auth/callback?state=s2&token=app-token-2'
      );
      expect(mocks.navigate).not.toHaveBeenCalledWith('/dashboard', { replace: true });
      expect(mocks.navigate).not.toHaveBeenCalledWith('/insurance/overview', { replace: true });
    });
  });

  it('returns password sign-ins to VS Code when the login query was dropped', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(
      'aziron_editor_auth_request',
      JSON.stringify({
        redirectUri: 'vscode://aziron.aziron-pulse-review/auth/callback?state=s3',
        editorClient: 'pulse',
        createdAt: Date.now(),
      })
    );
    mocks.dispatch.mockResolvedValue({
      type: 'auth/login/fulfilled',
      payload: { token: 'app-token-3' },
    });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(window.location.href).toBe(
        'vscode://aziron.aziron-pulse-review/auth/callback?state=s3&token=app-token-3'
      );
      expect(window.sessionStorage.getItem('aziron_editor_auth_request')).toBeNull();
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
    expect(decoded.editorClient).toBe('fusionx');
  });

  it('starts Microsoft SSO with Pulse editor auth metadata when requested by Pulse', async () => {
    const user = userEvent.setup();
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://app/cb');
    mocks.getEditorClientFromSearch.mockReturnValue('pulse');

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'SSO' }));

    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(true);
    expect(decoded.redirectUri).toBe('vscode://app/cb');
    expect(decoded.editorClient).toBe('pulse');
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
    const user = userEvent.setup();
    const state = window.btoa(JSON.stringify({ vscode: true, redirectUri: 'vscode://app/cb' }));
    mocks.location.search = `?code=vs-code&state=${state}`;
    window.sessionStorage.setItem('ms_oauth_state', state);
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ token: 'vs-token' }),
    });

    render(<Login />);

    await waitFor(() => {
      expect(screen.getByText('Signed in to FusionX')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Open Editor' }));
    expect(window.location.href).toBe('vscode://app/cb?token=vs-token');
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

  it('falls back to dashboard when the stored target is unsafe', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('aziron_post_auth_redirect', 'https://evil.example');
    mocks.dispatch.mockResolvedValue({ type: 'auth/login/fulfilled' });

    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
    expect(window.sessionStorage.getItem('aziron_post_auth_redirect')).toBeNull();
  });
});
