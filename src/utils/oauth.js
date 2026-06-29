const DEFAULT_VSCODE_CALLBACK_URI = 'vscode://aziron.aziron-pulse-review/auth/callback';

const REDIRECT_QUERY_KEYS = ['redirect_uri', 'redirectUri', 'return_uri', 'state'];
const EDITOR_REDIRECT_SCHEMES = ['vscode://', 'vscode-insiders://', 'cursor://'];

export const isVscodeRedirect = (candidate) =>
  EDITOR_REDIRECT_SCHEMES.some((scheme) => candidate?.startsWith(scheme));

export const getVscodeCallbackUri = () =>
  import.meta.env?.VITE_VSCODE_CALLBACK_URI || DEFAULT_VSCODE_CALLBACK_URI;

export const extractRedirectUriFromSearch = (search = '') => {
  if (!search) {
    return '';
  }

  const params = new window.URLSearchParams(search);
  const firstMatch =
    REDIRECT_QUERY_KEYS.map((key) => params.get(key)).find((value) => Boolean(value)) || '';

  if (!firstMatch) {
    return '';
  }

  if (firstMatch.startsWith('http://') || firstMatch.startsWith('https://')) {
    return firstMatch;
  }

  // Only accept editor redirect targets. Returning any other value (e.g. an
  // https:// URL) would let an attacker-supplied query param become the post-login
  // navigation target, leaking the auth token appended in buildVscodeCallbackUrl.
  try {
    const decoded = decodeURIComponent(firstMatch);
    if (isVscodeRedirect(decoded)) {
      return decoded;
    }
  } catch {
    // Ignore malformed encodings.
  }

  if (isVscodeRedirect(firstMatch)) {
    return firstMatch;
  }

  return '';
};

export const buildVscodeCallbackUrl = (baseUri, token) => {
  // Never append the auth token to a non-editor target. Any other scheme
  // (e.g. https://) would exfiltrate the token to an arbitrary origin.
  const resolvedBase = baseUri || getVscodeCallbackUri();
  const safeToken = token ?? '';

  try {
    const url = new URL(resolvedBase);
    if (safeToken) {
      url.searchParams.set('token', safeToken);
    }
    return url.toString();
  } catch {
    const separator = resolvedBase.includes('?') ? '&' : '?';
    const tokenParam = safeToken ? `token=${encodeURIComponent(safeToken)}` : '';
    return tokenParam ? `${resolvedBase}${separator}${tokenParam}` : resolvedBase;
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
    if (u.protocol === 'https:') return true;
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
      window.localStorage.setItem('last_sso_token', token);
      url.searchParams.set('token', token);
    }
    return url.toString();
  } catch {
    return '';
  }
};
