const DEFAULT_VSCODE_CALLBACK_URI = 'vscode://aziron.aziron-pulse-review/auth/callback';

const REDIRECT_QUERY_KEYS = ['redirect_uri', 'redirectUri', 'return_uri', 'state'];
const EDITOR_REDIRECT_SCHEMES = ['vscode://', 'vscode-insiders://', 'cursor://'];
const EDITOR_AUTH_QUERY_KEY = 'editor_auth';
const EDITOR_CLIENT_QUERY_KEY = 'editor_client';
const EDITOR_CLIENT_LABELS = {
  pulse: 'Aziron Pulse',
  fusionx: 'FusionX',
};

const isLoopbackEditorRedirect = (candidate) => {
  try {
    const url = new URL(candidate);
    const hostname = url.hostname.toLowerCase();
    const port = Number(url.port);

    return (
      url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(hostname) &&
      Number.isInteger(port) &&
      port >= 1024 &&
      port <= 65535 &&
      url.pathname === '/auth/callback'
    );
  } catch {
    return false;
  }
};

export const isVscodeRedirect = (candidate) =>
  EDITOR_REDIRECT_SCHEMES.some((scheme) => candidate?.startsWith(scheme)) ||
  isLoopbackEditorRedirect(candidate);

export const EDITOR_AUTH_REQUEST_STORAGE_KEY = 'aziron_editor_auth_request';
const EDITOR_AUTH_REQUEST_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

export const hasPendingEditorAuthRequest = () => {
  try {
    const raw = window.sessionStorage.getItem(EDITOR_AUTH_REQUEST_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const redirectUri = typeof parsed?.redirectUri === 'string' ? parsed.redirectUri : '';
    const createdAt = Number(parsed?.createdAt || 0);
    if (!redirectUri || !createdAt || Number.isNaN(createdAt)) return false;
    if (Date.now() - createdAt > EDITOR_AUTH_REQUEST_MAX_AGE_MS) return false;
    return isVscodeRedirect(redirectUri);
  } catch {
    return false;
  }
};

export const getVscodeCallbackUri = () =>
  import.meta.env?.VITE_VSCODE_CALLBACK_URI || DEFAULT_VSCODE_CALLBACK_URI;

export const getEditorClientFromSearch = (search = '') => {
  if (!search) {
    return '';
  }

  const params = new window.URLSearchParams(search);
  if (params.get(EDITOR_AUTH_QUERY_KEY) !== '1') {
    return '';
  }

  const client = params.get(EDITOR_CLIENT_QUERY_KEY) || '';
  return /^[a-z0-9_-]{1,32}$/i.test(client) ? client.toLowerCase() : '';
};

export const getEditorClientLabel = (client = '') =>
  EDITOR_CLIENT_LABELS[String(client || '').toLowerCase()] || 'FusionX';

export const extractRedirectUriFromSearch = (search = '') => {
  if (!search) {
    return '';
  }

  const params = new window.URLSearchParams(search);
  const isExplicitEditorRequest =
    params.get(EDITOR_AUTH_QUERY_KEY) === '1' && Boolean(getEditorClientFromSearch(search));
  const firstMatch =
    REDIRECT_QUERY_KEYS.map((key) => params.get(key)).find((value) => Boolean(value)) || '';

  if (!firstMatch) {
    return '';
  }

  // Only accept editor redirect targets. Returning any other value (e.g. an
  // https:// URL) would let an attacker-supplied query param become the post-login
  // navigation target, leaking the auth token appended in buildVscodeCallbackUrl.
  try {
    const decoded = decodeURIComponent(firstMatch);
    if (
      EDITOR_REDIRECT_SCHEMES.some((scheme) => decoded.startsWith(scheme)) ||
      (isExplicitEditorRequest && isLoopbackEditorRedirect(decoded))
    ) {
      return decoded;
    }
  } catch {
    // Ignore malformed encodings.
  }

  if (
    EDITOR_REDIRECT_SCHEMES.some((scheme) => firstMatch.startsWith(scheme)) ||
    (isExplicitEditorRequest && isLoopbackEditorRedirect(firstMatch))
  ) {
    return firstMatch;
  }

  return '';
};

export const isExplicitEditorAuthRequest = (search = '') => {
  if (!search) {
    return false;
  }

  const params = new window.URLSearchParams(search);
  return params.get(EDITOR_AUTH_QUERY_KEY) === '1' && Boolean(extractRedirectUriFromSearch(search));
};

export const isEditorAuthRequest = (search = '') =>
  Boolean(extractRedirectUriFromSearch(search)) || isExplicitEditorAuthRequest(search);

export const decodeOAuthStateParam = (stateParam = '') => {
  if (!stateParam) {
    return null;
  }

  try {
    return JSON.parse(window.atob(stateParam));
  } catch {
    return null;
  }
};

export function isVscodeOAuthState(stateParam = '') {
  const decoded = decodeOAuthStateParam(stateParam);
  return Boolean(decoded && decoded.vscode === true);
}

export const inferEditorClientFromRedirect = (redirectUri = '') => {
  if (!redirectUri) {
    return '';
  }

  if (/aziron-pulse-review/i.test(redirectUri)) {
    return 'pulse';
  }

  return '';
};

export const buildVscodeCallbackUrl = (baseUri, token) => {
  // Never append the auth token to a non-editor target. Any other scheme
  // (e.g. https://) would exfiltrate the token to an arbitrary origin.
  const resolvedBase = isVscodeRedirect(baseUri) ? baseUri : getVscodeCallbackUri();
  const safeToken = token ?? '';

  try {
    const url = new URL(resolvedBase);
    if (safeToken) {
      url.searchParams.set('token', safeToken);
      url.searchParams.set('access_token', safeToken);
    }
    return url.toString();
  } catch {
    const separator = resolvedBase.includes('?') ? '&' : '?';
    if (!safeToken) {
      return resolvedBase;
    }
    const encoded = encodeURIComponent(safeToken);
    return `${resolvedBase}${separator}token=${encoded}&access_token=${encoded}`;
  }
};

// --- Cross-app SSO handoff (allowlisted external apps, e.g. Visitor Mgmt) ---

// Origins permitted to receive an Aziron token via /sso/handoff. Comma-separated
// in VITE_EXTERNAL_REDIRECT_ALLOWLIST; defaults to the local visitor app origin.
// This allowlist is the security control: a token is ONLY ever handed to an
// origin listed here, preventing open-redirect / token-leak to arbitrary sites.
export const getExternalRedirectAllowlist = () => {
  const raw = import.meta.env?.VITE_EXTERNAL_REDIRECT_ALLOWLIST || 'http://localhost:5173';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

export const isAllowedExternalRedirect = (uri) => {
  if (!uri) return false;
  try {
    const u = new URL(uri);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return getExternalRedirectAllowlist().includes(u.origin);
  } catch {
    return false;
  }
};

export const buildExternalCallbackUrl = (baseUri, token) => {
  if (!isAllowedExternalRedirect(baseUri)) {
    return '';
  }

  try {
    const url = new URL(baseUri);
    if (token) {
      url.searchParams.set('token', token);
    }
    return url.toString();
  } catch {
    return '';
  }
};
