/**
 * Fence language parser.
 *
 * Supports current tags like `chartjs` and future versioned tags like
 * `chartjs:v1` while keeping markdown as the default rendering path.
 */

const FENCE_LANGUAGE_REGEX = /^([a-z0-9_-]+)(?::([a-z0-9._-]+))?$/i;

export const parseFenceLanguage = (language) => {
  if (typeof language !== 'string') {
    return null;
  }

  const trimmed = language.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }

  const match = trimmed.match(FENCE_LANGUAGE_REGEX);
  if (!match) {
    return null;
  }

  return {
    raw: trimmed,
    type: match[1],
    version: match[2] || null,
  };
};

export default parseFenceLanguage;
