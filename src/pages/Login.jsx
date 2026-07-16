import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Spinner } from '@/components/ui/spinner';
import { LoginForm } from '@/components/login-form';
import { useAuth } from '@/hooks/use-auth';
import { login, normalizeAuthSessionPayload, ssoLogin } from '@/redux/slices/authSlice';
import { setUserBackendUrl } from '@/lib/backendUrl';
import {
  buildVscodeCallbackUrl,
  EDITOR_AUTH_REQUEST_STORAGE_KEY,
  extractRedirectUriFromSearch,
  getEditorClientFromSearch,
  getEditorClientLabel,
  getVscodeCallbackUri,
  inferEditorClientFromRedirect,
  isExplicitEditorAuthRequest,
  isVscodeRedirect,
} from '@/utils/oauth';
import { consumePendingPostAuthTarget, storePendingPostAuthTarget } from '@/utils/postAuthRedirect';
import { buildVisitorAppCallbackUrl } from '@/utils/visitorAppRedirect';
import azironGroupedLogo from '@/assets/gif/aziron-logo.gif';
import { MS_OAUTH_STATE_STORAGE_KEY, VS_CODE_REDIRECT_DELAY_MS } from '@/constants';

const isElectron = /electron/i.test(navigator?.userAgent ?? '');
const AUTH_STORAGE_KEY = 'aziron-auth';
const EDITOR_AUTH_REQUEST_MAX_AGE_MS = 10 * 60 * 1000;

const normalizeEditorClient = (client = '') =>
  /^[a-z0-9_-]{1,32}$/i.test(client) ? client.toLowerCase() : '';

const createOAuthStateNonce = () =>
  window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const readStoredEditorAuthRequest = (_cacheKey = '') => {
  try {
    const raw = window.sessionStorage.getItem(EDITOR_AUTH_REQUEST_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const redirectUri =
      typeof parsed?.redirectUri === 'string' && isVscodeRedirect(parsed.redirectUri)
        ? parsed.redirectUri
        : '';
    const createdAt = Number(parsed?.createdAt || 0);

    if (
      !redirectUri ||
      !createdAt ||
      Number.isNaN(createdAt) ||
      Date.now() - createdAt > EDITOR_AUTH_REQUEST_MAX_AGE_MS
    ) {
      window.sessionStorage.removeItem(EDITOR_AUTH_REQUEST_STORAGE_KEY);
      return null;
    }

    return {
      redirectUri,
      editorClient: normalizeEditorClient(parsed?.editorClient),
    };
  } catch {
    window.sessionStorage.removeItem(EDITOR_AUTH_REQUEST_STORAGE_KEY);
    return null;
  }
};

const storeEditorAuthRequest = ({ redirectUri, editorClient }) => {
  if (!redirectUri || !isVscodeRedirect(redirectUri)) return;

  window.sessionStorage.setItem(
    EDITOR_AUTH_REQUEST_STORAGE_KEY,
    JSON.stringify({
      redirectUri,
      editorClient: normalizeEditorClient(editorClient),
      createdAt: Date.now(),
    })
  );
};

const clearStoredEditorAuthRequest = () => {
  window.sessionStorage.removeItem(EDITOR_AUTH_REQUEST_STORAGE_KEY);
};

const readPersistedAuthToken = () => {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return '';

    const parsed = JSON.parse(raw);
    return typeof parsed?.token === 'string' ? parsed.token : '';
  } catch {
    return '';
  }
};

const EDITOR_AUTH_HANDOFF_PREFIX = 'aziron_editor_handoff:';

const getEditorHandoffState = (redirectUri = '') => {
  try {
    return new URL(redirectUri).searchParams.get('state') || '';
  } catch {
    return '';
  }
};

const hasEditorHandoffCompleted = (redirectUri = '') => {
  const state = getEditorHandoffState(redirectUri);
  if (!state) {
    return false;
  }
  return window.sessionStorage.getItem(`${EDITOR_AUTH_HANDOFF_PREFIX}${state}`) === 'done';
};

const markEditorHandoffCompleted = (redirectUri = '') => {
  const state = getEditorHandoffState(redirectUri);
  if (state) {
    window.sessionStorage.setItem(`${EDITOR_AUTH_HANDOFF_PREFIX}${state}`, 'done');
  }
};

const getLocationStateTarget = (fromLocation) => {
  if (!fromLocation) return null;
  if (typeof fromLocation === 'string') return fromLocation;
  if (typeof fromLocation !== 'object') return null;

  const pathname = typeof fromLocation.pathname === 'string' ? fromLocation.pathname : '';
  const search = typeof fromLocation.search === 'string' ? fromLocation.search : '';
  const hash = typeof fromLocation.hash === 'string' ? fromLocation.hash : '';

  if (!pathname) return null;
  return `${pathname}${search}${hash}`;
};

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { isAuthenticated, token, user: authUser } = useAuth();

  const locationSearch = location.search || '';
  const locationStateFrom = location.state?.from;
  const locationStateTarget = useMemo(
    () => getLocationStateTarget(locationStateFrom),
    [locationStateFrom]
  );
  const params = new window.URLSearchParams(locationSearch);
  const authCode = params.get('code');
  const stateParam = params.get('state');
  const vscodeCandidate = extractRedirectUriFromSearch(locationSearch);
  const queryEditorClient = getEditorClientFromSearch(locationSearch);
  const storedEditorAuthRequest = useMemo(
    () => readStoredEditorAuthRequest(locationSearch),
    [locationSearch]
  );
  const effectiveEditorRedirectUri = vscodeCandidate || storedEditorAuthRequest?.redirectUri || '';
  // -----------------------------
  // Decode VS Code flow from state
  // -----------------------------
  const { isVscodeFlow, vscodeRedirectUri, stateEditorClient } = useMemo(() => {
    if (!stateParam) {
      return { isVscodeFlow: false, vscodeRedirectUri: null, stateEditorClient: '' };
    }
    try {
      const decoded = JSON.parse(window.atob(stateParam));
      // Only honor a vscode:// redirect target; otherwise fall back to the safe
      // default so an attacker-supplied URL can't become the post-login
      // navigation target (and leak the auth token appended to it).
      const candidate = decoded.redirectUri;
      return {
        isVscodeFlow: decoded.vscode || false,
        vscodeRedirectUri: isVscodeRedirect(candidate) ? candidate : getVscodeCallbackUri(),
        stateEditorClient: /^[a-z0-9_-]{1,32}$/i.test(decoded.editorClient || '')
          ? decoded.editorClient.toLowerCase()
          : '',
      };
    } catch {
      return { isVscodeFlow: false, vscodeRedirectUri: null, stateEditorClient: '' };
    }
  }, [stateParam]);
  const editorClient =
    queryEditorClient ||
    stateEditorClient ||
    storedEditorAuthRequest?.editorClient ||
    inferEditorClientFromRedirect(effectiveEditorRedirectUri) ||
    '';
  const editorProductName = getEditorClientLabel(editorClient);
  const hasProcessedRef = useRef(false);
  const vscodeTimerRef = useRef(null);
  const [persistedEditorRedirectUri, setPersistedEditorRedirectUri] = useState('');
  const [editorReturn, setEditorReturn] = useState(null);
  const authenticatedToken = isAuthenticated && token ? token : '';

  const resolvedEditorRedirectUri =
    effectiveEditorRedirectUri ||
    persistedEditorRedirectUri ||
    readStoredEditorAuthRequest()?.redirectUri ||
    '';
  const isEditorConnectRequest =
    Boolean(resolvedEditorRedirectUri) || isExplicitEditorAuthRequest(locationSearch);
  const persistedEditorAuthToken = useMemo(() => {
    if (authCode || authenticatedToken || !resolvedEditorRedirectUri) return '';
    return readPersistedAuthToken();
  }, [authCode, authenticatedToken, resolvedEditorRedirectUri]);
  const editorAuthToken = authenticatedToken || persistedEditorAuthToken;

  useEffect(() => {
    if (effectiveEditorRedirectUri) {
      setPersistedEditorRedirectUri(effectiveEditorRedirectUri);
    }
  }, [effectiveEditorRedirectUri]);

  useEffect(() => {
    if (locationStateTarget) {
      storePendingPostAuthTarget(locationStateTarget);
    }
  }, [locationStateTarget]);

  const authenticatedEditorReturn = useMemo(() => {
    if (authCode || !editorAuthToken || !resolvedEditorRedirectUri) return null;
    return {
      redirectUri: resolvedEditorRedirectUri,
      token: editorAuthToken,
      productName: editorProductName,
    };
  }, [authCode, editorAuthToken, editorProductName, resolvedEditorRedirectUri]);
  const activeEditorReturn = editorReturn || authenticatedEditorReturn;
  const activeEditorReturnRedirectUri = activeEditorReturn?.redirectUri;
  const activeEditorReturnToken = activeEditorReturn?.token;

  const startEditorReturn = useCallback(
    (redirectUri, finalToken) => {
      if (!redirectUri || !finalToken) return;
      setEditorReturn({
        redirectUri,
        token: finalToken,
        productName: editorProductName,
      });
    },
    [editorProductName]
  );

  useEffect(() => {
    if (!vscodeCandidate || hasEditorHandoffCompleted(vscodeCandidate)) return;

    storeEditorAuthRequest({
      redirectUri: vscodeCandidate,
      editorClient:
        queryEditorClient || inferEditorClientFromRedirect(vscodeCandidate) || 'fusionx',
    });
  }, [queryEditorClient, vscodeCandidate]);

  useEffect(() => {
    if (authCode || !editorAuthToken || !resolvedEditorRedirectUri || editorReturn) {
      return;
    }

    startEditorReturn(resolvedEditorRedirectUri, editorAuthToken);
  }, [authCode, editorAuthToken, editorReturn, resolvedEditorRedirectUri, startEditorReturn]);

  useEffect(() => {
    if (!editorReturn || authCode) return;
    if (!locationSearch.includes('redirect_uri=')) return;

    navigate('/login', { replace: true, state: { editorAuthHandoff: true } });
  }, [editorReturn, authCode, locationSearch, navigate]);

  const loginPathWithEditorRedirect = useCallback(() => {
    const redirectUri =
      effectiveEditorRedirectUri || readStoredEditorAuthRequest()?.redirectUri || '';
    if (!redirectUri) {
      return '/login';
    }
    return `/login?redirect_uri=${encodeURIComponent(redirectUri)}`;
  }, [effectiveEditorRedirectUri]);

  const navigateAfterAuthSuccess = useCallback(
    (session = {}) => {
      const pendingTarget = consumePendingPostAuthTarget();
      if (pendingTarget) {
        navigate(pendingTarget, { replace: true });
        return;
      }

      const visitorAppUrl = buildVisitorAppCallbackUrl({
        user: session.user ?? authUser,
        token: session.token ?? token,
      });
      if (visitorAppUrl) {
        window.location.replace(visitorAppUrl);
        return;
      }

      navigate('/dashboard', { replace: true });
    },
    [authUser, navigate, token]
  );

  useEffect(() => {
    if (!activeEditorReturnRedirectUri || !activeEditorReturnToken) return undefined;
    if (hasEditorHandoffCompleted(activeEditorReturnRedirectUri)) return undefined;

    clearStoredEditorAuthRequest();
    markEditorHandoffCompleted(activeEditorReturnRedirectUri);

    if (vscodeTimerRef.current) {
      clearTimeout(vscodeTimerRef.current);
      vscodeTimerRef.current = null;
    }

    vscodeTimerRef.current = setTimeout(() => {
      window.location.href = buildVscodeCallbackUrl(
        activeEditorReturnRedirectUri,
        activeEditorReturnToken
      );
    }, VS_CODE_REDIRECT_DELAY_MS);

    return () => {
      if (vscodeTimerRef.current) {
        clearTimeout(vscodeTimerRef.current);
        vscodeTimerRef.current = null;
      }
    };
  }, [activeEditorReturnRedirectUri, activeEditorReturnToken]);

  // -----------------------------
  // Handle Microsoft / VS Code OAuth callback
  // -----------------------------
  useEffect(() => {
    if (!authCode || hasProcessedRef.current) return;
    hasProcessedRef.current = true;

    const expectedState = window.sessionStorage.getItem(MS_OAUTH_STATE_STORAGE_KEY);
    if (!stateParam || !expectedState || stateParam !== expectedState) {
      toast.error('Authentication failed: Invalid OAuth state. Please try signing in again.');
      window.sessionStorage.removeItem(MS_OAUTH_STATE_STORAGE_KEY);
      navigate(loginPathWithEditorRedirect(), { replace: true });
      return;
    }
    window.sessionStorage.removeItem(MS_OAUTH_STATE_STORAGE_KEY);

    let cancelled = false;

    dispatch(ssoLogin(authCode))
      .unwrap()
      .then((res) => {
        if (cancelled) return;
        const session = normalizeAuthSessionPayload(res);
        const finalToken = session.token;

        if (isVscodeFlow && finalToken) {
          startEditorReturn(vscodeRedirectUri, finalToken);
          navigate('/login', { replace: true, state: { editorAuthHandoff: true } });
        } else {
          navigateAfterAuthSuccess(session);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(
          err?.message ||
            'SSO Login failed. Please try again or contact support if the issue persists.'
        );
        navigate(loginPathWithEditorRedirect(), { replace: true });
      });

    return () => {
      cancelled = true;
      if (vscodeTimerRef.current) {
        clearTimeout(vscodeTimerRef.current);
        vscodeTimerRef.current = null;
      }
    };
  }, [
    authCode,
    dispatch,
    isVscodeFlow,
    loginPathWithEditorRedirect,
    stateParam,
    vscodeRedirectUri,
    navigateAfterAuthSuccess,
    navigate,
    startEditorReturn,
  ]);

  // -----------------------------
  // Normal username/password form
  // -----------------------------
  const initialValues = isElectron
    ? {
        serverUrl: '',
        username: '',
        password: '',
      }
    : { username: '', password: '' };
  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validationRules = {
    serverUrl: [
      (value) => (!value?.trim() ? 'Server URL is required' : ''),
      (value) => {
        try {
          new URL(value?.trim() ?? '');
          return '';
        } catch {
          return 'Enter a valid URL (e.g. https://api.example.com)';
        }
      },
    ],
    username: [
      (value) => (!value?.trim() ? 'Username is required' : ''),
      (value) => (value?.trim().length < 3 ? 'Username must be at least 3 characters' : ''),
      (value) =>
        !/^[a-zA-Z0-9_]+$/.test(value?.trim() ?? '')
          ? 'Username must contain only letters, numbers and underscores'
          : '',
    ],
    password: [
      (value) => (!value ? 'Password is required' : ''),
      // (value) => (value?.length < 6 ? 'Password must be at least 6 characters' : ''),
      // (value) =>
      //   !/(?=.*[A-Z])/.test(value) ? 'Password must contain at least one uppercase letter' : '',
      // (value) =>
      //   !/(?=.*[a-z])/.test(value) ? 'Password must contain at least one lowercase letter' : '',
      // (value) => (!/(?=.*[0-9])/.test(value) ? 'Password must contain at least one number' : ''),
      // (value) =>
      //   !/(?=.*[!@#$%^&*])/.test(value) ? 'Password must contain at least one special character' : '',
    ],
  };

  const runValidation = (fieldName, value) => {
    if (fieldName === 'serverUrl' && !isElectron) return '';
    const rules = validationRules[fieldName] ?? [];

    for (const validate of rules) {
      const result = validate(value);

      if (result) {
        return result;
      }
    }

    return '';
  };

  const validateAll = (vals) => {
    const out = {};
    for (const key of Object.keys(vals)) {
      out[key] = runValidation(key, vals[key]);
    }
    return out;
  };

  const isValid = Object.values(validateAll(values)).every((message) => !message);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs = validateAll(values);
    setErrors(errs);
    setTouched(
      isElectron
        ? { serverUrl: true, username: true, password: true }
        : { username: true, password: true }
    );

    if (Object.values(errs).some(Boolean)) return;

    setFormError('');

    setIsSubmitting(true);
    try {
      if (isElectron) {
        setUserBackendUrl(values.serverUrl);
      }
      const result = await dispatch(
        login({ username: values.username.trim(), password: values.password })
      );
      if (login.fulfilled.match(result)) {
        const session = normalizeAuthSessionPayload(result.payload);
        const finalToken = session.token;
        if (effectiveEditorRedirectUri && finalToken) {
          startEditorReturn(effectiveEditorRedirectUri, finalToken);
          navigate('/login', { replace: true, state: { editorAuthHandoff: true } });
          return;
        }
        navigateAfterAuthSuccess(session);
      } else {
        setFormError(result.payload || 'unable to login');
      }
    } catch (err) {
      setFormError(err.message || 'Unable to login. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOnChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: runValidation(name, value) }));
  };

  const handleOnBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
  };

  // -----------------------------
  // Handle Microsoft SSO login
  // -----------------------------
  const handleSSOLogin = () => {
    const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID;
    const tenantId = import.meta.env.VITE_MICROSOFT_TENANT_ID || 'common';
    const scope = import.meta.env.VITE_MICROSOFT_SCOPE || 'openid profile email offline_access';

    if (!clientId) {
      return toast.error('Microsoft OAuth is not properly configured. Please contact support.');
    }

    const redirectUri = `${window.location.origin}/auth/callback`;

    const stateObj = effectiveEditorRedirectUri
      ? {
          nonce: createOAuthStateNonce(),
          vscode: true,
          redirectUri: effectiveEditorRedirectUri,
          editorClient: editorClient || 'fusionx',
        }
      : { nonce: createOAuthStateNonce(), vscode: false };

    const state = window.btoa(JSON.stringify(stateObj));
    window.sessionStorage.setItem(MS_OAUTH_STATE_STORAGE_KEY, state);

    const params = new window.URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'query',
      scope,
      prompt: 'select_account',
      state,
    });

    window.location.href = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?${params.toString()}`;
  };

  // -----------------------------
  // Already logged in → redirect
  // -----------------------------
  if (!authCode && isAuthenticated && isEditorConnectRequest && !activeEditorReturn) {
    return (
      <div className="h-full p-2">
        <div className="h-full flex items-center justify-center gap-2 rounded-sm p-4">
          <div className="flex flex-col items-center gap-2 text-foreground">
            <Spinner variant="circle" />
            <p>Connecting {editorProductName}...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!authCode && isAuthenticated && !activeEditorReturn && !isEditorConnectRequest)
    return <Navigate to="/dashboard" replace />;

  // -----------------------------
  // OAuth loading UI
  // -----------------------------
  if (authCode || activeEditorReturn) {
    return (
      <div className="h-full p-2">
        <div className="h-full flex items-center justify-center gap-2 rounded-sm p-4">
          {isVscodeFlow || activeEditorReturn ? (
            activeEditorReturn ? (
              <div className="flex flex-col items-center gap-4 text-white">
                <div className="text-lg font-semibold">
                  Signed in to {activeEditorReturn.productName}
                </div>
                <p className="text-sm text-white/70 text-center">
                  Return to Cursor. If it does not reopen automatically, click{' '}
                  <strong>Open Editor</strong> below — the browser may block automatic redirects.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    (window.location.href = buildVscodeCallbackUrl(
                      activeEditorReturn.redirectUri,
                      activeEditorReturn.token
                    ))
                  }
                  className="px-4 py-2 rounded bg-[#1F3B6F] text-white hover:bg-[#23447f]"
                >
                  Open Editor
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 text-white">
                <Spinner variant="circle" />
                <p>Finishing sign-in...</p>
              </div>
            )
          ) : (
            <>
              {/* <Spinner className="text-white" variant="circle" size={100}  /> */}
              <div className="flex flex-col gap-4 items-center">
                {/* Spinner wrapper */}
                <div className="relative h-24 w-24 flex items-center justify-center">
                  {/* Rotating gradient ring */}
                  <div className="absolute inset-1 rounded-full bg-[conic-gradient(#2563EB,#D9D9D900,#2563EB)] animate-spin" />

                  {/* Inner circle */}
                  <div className="relative flex items-center justify-center h-20 w-20 rounded-full bg-background">
                    <img src={azironGroupedLogo} alt="Aziron logo" className="h-12 w-12" />
                  </div>
                </div>

                <p className="text-center text-foreground mt-4">Authentication in Progress</p>

                <p className="text-center text-muted-foreground">
                  Please wait while we verify your account…
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // -----------------------------
  // Normal login form
  // -----------------------------
  return (
    <LoginForm
      onSubmit={handleSubmit}
      values={values}
      errors={errors}
      touched={touched}
      formError={formError}
      isSubmitting={isSubmitting}
      isValid={isValid}
      onChange={handleOnChange}
      onBlur={handleOnBlur}
      onSSOLogin={handleSSOLogin}
      showUrlField={isElectron}
    />
  );
}
