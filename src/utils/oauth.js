// added for fallback
const DEFAULT_VSCODE_CALLBACK_URI = 'vscode://RooVeterinaryInc.roo-cline/auth/callback';

const REDIRECT_QUERY_KEYS = ['redirect_uri', 'redirectUri', 'return_uri', 'state'];

export const isVscodeRedirect = (candidate) => Boolean(candidate?.startsWith('vscode://'));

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

  // Only accept vscode:// redirect targets. Returning any other value (e.g. an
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
  // Never append the auth token to a non-vscode:// target. Any other scheme
  // (e.g. https://) would exfiltrate the token to an arbitrary origin.
  const resolvedBase = isVscodeRedirect(baseUri) ? baseUri : getVscodeCallbackUri();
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
