export function getErrorMessage(error, fallback = 'Something went wrong') {
  if (!error) return fallback;

  if (typeof error === 'string') return error;
  if (error instanceof Error && typeof error.message === 'string') return error.message;

  if (Array.isArray(error)) {
    const message = error
      .map((entry) => getErrorMessage(entry, ''))
      .filter(Boolean)
      .join(', ');
    return message || fallback;
  }

  if (typeof error === 'object') {
    const preferredKeys = ['error', 'message', 'detail', 'title'];
    for (const key of preferredKeys) {
      if (typeof error[key] === 'string' && error[key].trim()) {
        return error[key];
      }
    }

    if (Array.isArray(error.errors)) {
      const nested = error.errors
        .map((entry) => getErrorMessage(entry, ''))
        .filter(Boolean)
        .join(', ');
      if (nested) return nested;
    }

    try {
      return JSON.stringify(error);
    } catch {
      return fallback;
    }
  }

  return String(error);
}
