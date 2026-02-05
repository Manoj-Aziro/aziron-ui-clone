// added for fallback
const DEFAULT_VSCODE_CALLBACK_URI = 'vscode://RooVeterinaryInc.roo-cline/auth/google/callback';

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
