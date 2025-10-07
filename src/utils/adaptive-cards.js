const isObject = (value) => typeof value === 'object' && value !== null;

export const parseAdaptiveCardPayload = (raw) => {
  if (raw === null || raw === undefined) {
    return null;
  }

  let parsed = raw;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();

    if (!trimmed) {
      return null;
    }

    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  if (!isObject(parsed)) {
    return null;
  }

  const candidate = isObject(parsed.payload) ? parsed.payload : parsed;
  const type = typeof candidate.type === 'string' ? candidate.type.toLowerCase() : '';

  if (type !== 'adaptivecard') {
    return null;
  }

  return candidate;
};
