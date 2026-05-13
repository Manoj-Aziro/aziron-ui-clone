const getArrayErrorMessage = (errors, fallback) => {
  const message = errors
    .map((entry) => getErrorMessage(entry, ''))
    .filter(Boolean)
    .join(', ');

  return message || fallback;
};

const getObjectErrorMessage = (error, fallback) => {
  const preferredKeys = ['error', 'message', 'detail', 'title'];

  for (const key of preferredKeys) {
    if (typeof error[key] === 'string' && error[key].trim()) {
      return error[key];
    }
  }

  if (Array.isArray(error.errors)) {
    const nested = getArrayErrorMessage(error.errors, '');
    if (nested) {
      return nested;
    }
  }

  try {
    return JSON.stringify(error);
  } catch {
    return fallback;
  }
};

export function getErrorMessage(error, fallback = 'Something went wrong') {
  if (!error) return fallback;

  if (typeof error === 'string') return error;
  if (error instanceof Error && typeof error.message === 'string') return error.message;

  if (Array.isArray(error)) {
    return getArrayErrorMessage(error, fallback);
  }

  if (typeof error === 'object') {
    return getObjectErrorMessage(error, fallback);
  }

  return String(error);
}
