const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

export function normalizePeopleEmails(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
      .map((entry) => entry.toLowerCase());
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return normalizePeopleEmails(parsed);
      } catch {
        // fall through to comma split
      }
    }
    return trimmed
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => entry.toLowerCase());
  }

  return [];
}

export function dedupePeopleEmails(emails) {
  const seen = new Set();
  const result = [];
  (Array.isArray(emails) ? emails : []).forEach((email) => {
    const normalized = String(email || '')
      .trim()
      .toLowerCase();
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    result.push(normalized);
  });
  return result;
}

export function validatePeopleEmails(emails) {
  const normalized = dedupePeopleEmails(emails);
  if (normalized.length === 0) {
    return { valid: true, message: '' };
  }

  const invalid = normalized.filter((email) => !EMAIL_PATTERN.test(email));
  if (invalid.length > 0) {
    return { valid: false, message: 'Each selected person must be a valid email address.' };
  }

  return { valid: true, message: '' };
}

export function getPeopleVariableEmails(variable) {
  const raw = variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? [];
  return dedupePeopleEmails(normalizePeopleEmails(raw));
}

export function preparePeopleVariableForBackend(variable, { syncDefaultValue = false } = {}) {
  const emails = getPeopleVariableEmails(variable);

  const next = {
    ...variable,
    type: 'people',
    value: emails,
  };

  if (syncDefaultValue) {
    next.default_value = emails;
    if (Object.prototype.hasOwnProperty.call(variable, 'default')) {
      next.default = emails;
    }
  } else if (
    (next.default_value == null ||
      (Array.isArray(next.default_value) && next.default_value.length === 0)) &&
    emails.length > 0
  ) {
    next.default_value = emails;
  }

  return next;
}

export function normalizeUser(user) {
  const firstName = user?.firstName ?? user?.first_name ?? '';
  const lastName = user?.lastName ?? user?.last_name ?? '';
  const name = user?.name ?? user?.username ?? `${firstName} ${lastName}`.trim();
  return {
    id: user?.id,
    name: name || user?.email || '',
    firstName,
    lastName,
    email: String(user?.email ?? '')
      .trim()
      .toLowerCase(),
    avatar: user?.avatar ?? user?.profile_picture ?? undefined,
    color: user?.color ?? undefined,
  };
}

export function normalizeUsersResponse(response) {
  if (Array.isArray(response)) return response.map(normalizeUser).filter((user) => user.email);
  if (Array.isArray(response?.items)) {
    return response.items.map(normalizeUser).filter((user) => user.email);
  }
  if (Array.isArray(response?.users)) {
    return response.users.map(normalizeUser).filter((user) => user.email);
  }
  if (Array.isArray(response?.data)) {
    return response.data.map(normalizeUser).filter((user) => user.email);
  }
  return [];
}
