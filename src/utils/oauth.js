// added for fallback
const DEFAULT_VSCODE_CALLBACK_URI = 'vscode://RooVeterinaryInc.roo-cline/auth/callback';

const REDIRECT_QUERY_KEYS = ['redirect_uri', 'redirectUri', 'return_uri', 'state'];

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

  try {
    const decoded = decodeURIComponent(firstMatch);
    if (decoded.startsWith('vscode://')) {
      return decoded;
    }
  } catch {
    // Ignore malformed encodings and fall back to raw value.
  }

  return firstMatch;
};

export const buildVscodeCallbackUrl = (baseUri, token) => {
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

export const isVscodeRedirect = (candidate) => Boolean(candidate?.startsWith('vscode://'));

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

// Append the auth token to an (allowlisted) external callback URL. Same
// URL-building logic as the VS Code flow.
export const buildExternalCallbackUrl = buildVscodeCallbackUrl;
