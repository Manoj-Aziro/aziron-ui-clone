import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Login from '../Login';

// Complementary coverage cases for src/pages/Login.jsx.
// The sibling login.test.jsx already covers: authenticated redirect, invalid
// oauth state, successful web sso flow, form validate+submit success, login
// rejection -> formError. This file adds: handleSSOLogin (all branches),
// VS Code OAuth flow (loading + done UI + Open Editor button), the
// extractRedirectUriFromSearch vscode branch, handleOnBlur, validation errors,
// and the sso rejection / network error paths.

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  location: { search: '' },
  toastError: vi.fn(),
  useAuth: vi.fn(),
  loginThunk: vi.fn((payload) => ({ type: 'auth/login', payload })),
  ssoThunk: vi.fn((code) => ({ type: 'auth/ssoLogin', payload: code })),
  extractRedirectUriFromSearch: vi.fn(),
  getEditorClientFromSearch: vi.fn(),
  isExplicitEditorAuthRequest: vi.fn(),
  buildVscodeCallbackUrl: vi.fn((uri, token) => `${uri}?token=${token}`),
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
  buildVscodeCallbackUrl: (...args) => mocks.buildVscodeCallbackUrl(...args),
  extractRedirectUriFromSearch: (...args) => mocks.extractRedirectUriFromSearch(...args),
  getEditorClientFromSearch: (...args) => mocks.getEditorClientFromSearch(...args),
  getEditorClientLabel: (client) => (client === 'pulse' ? 'Aziron Pulse' : 'FusionX'),
  getVscodeCallbackUri: () => 'vscode://default/callback',
  inferEditorClientFromRedirect: (uri) => (uri?.includes('aziron-pulse-review') ? 'pulse' : ''),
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
        <button onClick={() => props.onChange({ target: { name: 'username', value: 'ab' } })}>
          BadUsername
        </button>
        <button onClick={() => props.onChange({ target: { name: 'password', value: 'secret' } })}>
          Password
        </button>
        <button onClick={() => props.onBlur({ target: { name: 'username' } })}>BlurUsername</button>
        <button onClick={() => props.onSSOLogin()}>SSO</button>
        <div data-testid="form-error">{props.formError}</div>
        <div data-testid="is-valid">{String(props.isValid)}</div>
        <div data-testid="is-submitting">{String(props.isSubmitting)}</div>
        <div data-testid="username-error">{props.errors.username || ''}</div>
        <div data-testid="touched-username">{String(props.touched.username || false)}</div>
      </div>
    );
  },
}));

vi.mock('@/constants', () => ({
  MS_OAUTH_STATE_STORAGE_KEY: 'ms_oauth_state',
  VS_CODE_REDIRECT_DELAY_MS: 10,
}));

vi.mock('@/assets/gif/aziron-logo.gif', () => ({ default: 'logo.gif' }));

// import.meta.env cannot be replaced via Object.defineProperty in this runtime,
// so use Vitest's stubEnv API. Blank the known keys first so machine-level env
// vars cannot leak into fallback/missing-config assertions.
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

let assignedHref;

beforeEach(() => {
  mocks.dispatch.mockReset();
  mocks.navigate.mockReset();
  mocks.toastError.mockReset();
  mocks.loginThunk.mockClear();
  mocks.ssoThunk.mockClear();
  mocks.LoginForm.mockClear();
  mocks.buildVscodeCallbackUrl.mockClear();
  mocks.extractRedirectUriFromSearch.mockReset();
  mocks.getEditorClientFromSearch.mockReset();
  mocks.isExplicitEditorAuthRequest.mockReset();
  mocks.location.search = '';
  mocks.useAuth.mockReturnValue({ isAuthenticated: false, token: 'final-token' });
  mocks.extractRedirectUriFromSearch.mockReturnValue('');
  mocks.getEditorClientFromSearch.mockReturnValue('');
  mocks.isExplicitEditorAuthRequest.mockReturnValue(false);

  setEnv({
    VITE_MICROSOFT_CLIENT_ID: 'client-id',
    VITE_MICROSOFT_TENANT_ID: 'tenant-1',
    VITE_MICROSOFT_SCOPE: 'openid profile',
  });

  assignedHref = undefined;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      origin: 'http://localhost:5173',
      get href() {
        return assignedHref;
      },
      set href(v) {
        assignedHref = v;
      },
    },
  });

  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Login handleSSOLogin', () => {
  it('builds the Microsoft authorize URL and stores oauth state (non-vscode)', async () => {
    const user = userEvent.setup();

    render(<Login />);
    await user.click(screen.getByRole('button', { name: 'SSO' }));

    expect(assignedHref).toContain(
      'https://login.microsoftonline.com/tenant-1/oauth2/v2.0/authorize?'
    );
    expect(assignedHref).toContain('client_id=client-id');
    expect(assignedHref).toContain('redirect_uri=http');

    // The state was persisted to sessionStorage and is a non-vscode payload.
    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(false);
    expect(decoded.nonce).toBeTruthy();
  });

  it('embeds vscode redirect target in oauth state when a vscode candidate is present', async () => {
    const user = userEvent.setup();
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://ext/cb');

    render(<Login />);
    await user.click(screen.getByRole('button', { name: 'SSO' }));

    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(true);
    expect(decoded.redirectUri).toBe('vscode://ext/cb');
    expect(decoded.editorClient).toBe('fusionx');
  });

  it('embeds Pulse editor metadata in oauth state for Pulse Connect requests', async () => {
    const user = userEvent.setup();
    mocks.extractRedirectUriFromSearch.mockReturnValue('vscode://ext/cb');
    mocks.getEditorClientFromSearch.mockReturnValue('pulse');

    render(<Login />);
    await user.click(screen.getByRole('button', { name: 'SSO' }));

    const storedState = window.sessionStorage.getItem('ms_oauth_state');
    expect(storedState).toBeTruthy();
    const decoded = JSON.parse(window.atob(storedState));
    expect(decoded.vscode).toBe(true);
    expect(decoded.redirectUri).toBe('vscode://ext/cb');
    expect(decoded.editorClient).toBe('pulse');
  });

  it('falls back to the "common" tenant and default scope when env vars are missing', async () => {
    const user = userEvent.setup();
    setEnv({ VITE_MICROSOFT_CLIENT_ID: 'client-id' });

    render(<Login />);
    await user.click(screen.getByRole('button', { name: 'SSO' }));

    expect(assignedHref).toContain('/common/oauth2/v2.0/authorize?');
    expect(assignedHref).toContain('scope=openid');
  });

  it('shows an error toast and does not redirect when client id is missing', async () => {
    const user = userEvent.setup();
    setEnv({});

    render(<Login />);
    await user.click(screen.getByRole('button', { name: 'SSO' }));

    expect(mocks.toastError).toHaveBeenCalledWith(
      'Microsoft OAuth is not properly configured. Please contact support.'
    );
    expect(assignedHref).toBeUndefined();
  });
});

describe('Login VS Code OAuth flow', () => {
  const vscodeState = window.btoa(JSON.stringify({ vscode: true, redirectUri: 'vscode://ext/cb' }));

  it('shows the "Finishing sign-in" loading UI while the vscode sso resolves', async () => {
    mocks.location.search = `?code=vs-code&state=${vscodeState}`;
    window.sessionStorage.setItem('ms_oauth_state', vscodeState);
    // dispatch returns a thenable that never resolves during this assertion window
    mocks.dispatch.mockReturnValue({ unwrap: () => new Promise(() => {}) });

    render(<Login />);

    expect(screen.getByText('Finishing sign-in...')).toBeInTheDocument();
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
  });

  it('completes the vscode flow: shows the done UI and redirects to vscode callback', async () => {
    vi.useFakeTimers();
    try {
      mocks.location.search = `?code=vs-code&state=${vscodeState}`;
      window.sessionStorage.setItem('ms_oauth_state', vscodeState);
      mocks.dispatch.mockReturnValue({
        unwrap: () => Promise.resolve({ token: 'vs-token' }),
      });

      render(<Login />);

      // Flush the resolved promise chain.
      await vi.waitFor(() => {
        expect(screen.getByText('Signed in to FusionX')).toBeInTheDocument();
      });

      // The redirect to the vscode callback runs after the delay timer.
      vi.advanceTimersByTime(20);
      expect(mocks.buildVscodeCallbackUrl).toHaveBeenCalledWith('vscode://ext/cb', 'vs-token');
      expect(assignedHref).toBe('vscode://ext/cb?token=vs-token');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Open Editor button manually triggers the vscode callback redirect', async () => {
    vi.useFakeTimers();
    try {
      mocks.location.search = `?code=vs-code&state=${vscodeState}`;
      window.sessionStorage.setItem('ms_oauth_state', vscodeState);
      mocks.dispatch.mockReturnValue({
        unwrap: () => Promise.resolve({ token: 'vs-token' }),
      });

      render(<Login />);

      await vi.waitFor(() => {
        expect(screen.getByRole('button', { name: 'Open Editor' })).toBeInTheDocument();
      });

      // Clear the auto-redirect call from the timer-effect so we isolate the click.
      vi.advanceTimersByTime(20);
      mocks.buildVscodeCallbackUrl.mockClear();

      screen.getByRole('button', { name: 'Open Editor' }).click();

      expect(mocks.buildVscodeCallbackUrl).toHaveBeenCalledWith('vscode://ext/cb', 'vs-token');
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles a malformed vscode state param (JSON parse failure) gracefully', async () => {
    // state is present but not valid base64 JSON -> catch branch sets defaults
    mocks.location.search = '?code=vs-code&state=%%%not-base64%%%';
    window.sessionStorage.setItem('ms_oauth_state', '%%%not-base64%%%');
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ token: 'tok' }),
    });

    render(<Login />);

    // isVscodeFlow is false here, so it goes to the standard "Authentication in
    // Progress" loading UI, then navigates to dashboard.
    expect(screen.getByText('Authentication in Progress')).toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
  });

  it('honors a non-vscode redirectUri by falling back to default vscode callback uri', async () => {
    vi.useFakeTimers();
    try {
      const httpsState = window.btoa(
        JSON.stringify({ vscode: true, redirectUri: 'https://evil.example' })
      );
      mocks.location.search = `?code=vs-code&state=${httpsState}`;
      window.sessionStorage.setItem('ms_oauth_state', httpsState);
      mocks.dispatch.mockReturnValue({
        unwrap: () => Promise.resolve({ token: 'vs-token' }),
      });

      render(<Login />);

      await vi.waitFor(() => {
        expect(screen.getByText('Signed in to FusionX')).toBeInTheDocument();
      });
      vi.advanceTimersByTime(20);

      // attacker https URL is rejected -> default vscode callback uri used.
      expect(mocks.buildVscodeCallbackUrl).toHaveBeenCalledWith(
        'vscode://default/callback',
        'vs-token'
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('labels Pulse editor callback screens without changing the legacy FusionX default', async () => {
    vi.useFakeTimers();
    try {
      const pulseState = window.btoa(
        JSON.stringify({ vscode: true, redirectUri: 'vscode://ext/cb', editorClient: 'pulse' })
      );
      mocks.location.search = `?code=vs-code&state=${pulseState}`;
      window.sessionStorage.setItem('ms_oauth_state', pulseState);
      mocks.dispatch.mockReturnValue({
        unwrap: () => Promise.resolve({ token: 'pulse-token' }),
      });

      render(<Login />);

      await vi.waitFor(() => {
        expect(screen.getByText('Signed in to Aziron Pulse')).toBeInTheDocument();
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Login sso error paths', () => {
  it('toasts the error message and navigates to login on sso rejection', async () => {
    mocks.location.search = '?code=code-x&state=state-ok';
    window.sessionStorage.setItem('ms_oauth_state', 'state-ok');
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.reject({ message: 'sso boom' }),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sso boom');
      expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true });
    });
  });

  it('uses the default error message when sso rejection has no message', async () => {
    mocks.location.search = '?code=code-y&state=state-ok';
    window.sessionStorage.setItem('ms_oauth_state', 'state-ok');
    mocks.dispatch.mockReturnValue({
      unwrap: () => Promise.reject({}),
    });

    render(<Login />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        'SSO Login failed. Please try again or contact support if the issue persists.'
      );
    });
  });
});

describe('Login form change/blur/validation', () => {
  it('marks a field touched on blur', async () => {
    const user = userEvent.setup();
    render(<Login />);

    expect(screen.getByTestId('touched-username')).toHaveTextContent('false');
    await user.click(screen.getByRole('button', { name: 'BlurUsername' }));
    expect(screen.getByTestId('touched-username')).toHaveTextContent('true');
  });

  it('surfaces a per-field validation error on change for an invalid username', async () => {
    const user = userEvent.setup();
    render(<Login />);

    await user.click(screen.getByRole('button', { name: 'BadUsername' }));
    expect(screen.getByTestId('username-error')).toHaveTextContent(
      'Username must be at least 3 characters'
    );
    expect(screen.getByTestId('is-valid')).toHaveTextContent('false');
  });

  it('does not dispatch login when the form is invalid on submit', async () => {
    const user = userEvent.setup();
    render(<Login />);

    // Submit immediately with empty values -> validation blocks dispatch.
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(mocks.loginThunk).not.toHaveBeenCalled();
    expect(screen.getByTestId('touched-username')).toHaveTextContent('true');
    expect(screen.getByTestId('username-error')).toHaveTextContent('Username is required');
  });

  it('sets a fallback form error when login is rejected with no payload', async () => {
    const user = userEvent.setup();
    mocks.dispatch.mockResolvedValue({ type: 'auth/login/rejected', payload: undefined });

    render(<Login />);
    await user.click(screen.getByRole('button', { name: 'Username' }));
    await user.click(screen.getByRole('button', { name: 'Password' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => {
      expect(screen.getByTestId('form-error')).toHaveTextContent('unable to login');
    });
  });

  it('catches a thrown dispatch and sets the network form error', async () => {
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
});
