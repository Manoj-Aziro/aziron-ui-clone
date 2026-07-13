const TIME_UNITS = [
  { aliases: ['minute', 'minutes', 'min', 'm'], short: 'm' },
  { aliases: ['hour', 'hours', 'h'], short: 'h' },
  { aliases: ['day', 'days', 'd'], short: 'd' },
  { aliases: ['week', 'weeks', 'w'], short: 'w' },
  { aliases: ['month', 'months', 'mo'], short: 'mo' },
  { aliases: ['year', 'years', 'y'], short: 'y' },
];

const getAgoLabel = (shortValue, t) => {
  if (typeof t === 'function') {
    return t('time.agoShort', { value: shortValue, defaultValue: `${shortValue} ago` });
  }

  return `${shortValue} ago`;
};

const getNowLabel = (t) => {
  if (typeof t === 'function') {
    return t('time.now', { defaultValue: 'now' });
  }

  return 'now';
};

const getRelativeTimeLabel = (value, t) => {
  const now = Date.now();
  const target = new Date(value).getTime();

  if (Number.isNaN(target)) {
    return null;
  }

  const diffMs = Math.max(now - target, 0);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return getNowLabel(t);
  if (diffMs < hour) return getAgoLabel(`${Math.floor(diffMs / minute)}m`, t);
  if (diffMs < day) return getAgoLabel(`${Math.floor(diffMs / hour)}h`, t);
  if (diffMs < 7 * day) return getAgoLabel(`${Math.floor(diffMs / day)}d`, t);
  if (diffMs < 30 * day) return getAgoLabel(`${Math.floor(diffMs / (7 * day))}w`, t);
  if (diffMs < 365 * day) return getAgoLabel(`${Math.floor(diffMs / (30 * day))}mo`, t);
  return getAgoLabel(`${Math.floor(diffMs / (365 * day))}y`, t);
};

export const formatNotificationTime = (value, t) => {
  if (value == null) {
    return '';
  }

  if (value instanceof Date || typeof value === 'number') {
    return getRelativeTimeLabel(value, t) || String(value);
  }

  if (typeof value !== 'string') {
    return String(value);
  }

  const raw = value.trim();
  if (!raw) return '';

  const relative = getRelativeTimeLabel(raw, t);
  if (relative) return relative;

  const normalized = raw.toLowerCase();
  if (normalized === 'just now') return getNowLabel(t);

  const match =
    /^(\d+)\s*(minute|minutes|min|m|hour|hours|h|day|days|d|week|weeks|w|month|months|mo|year|years|y)\s*ago$/.exec(
      normalized
    );
  if (!match) {
    return raw;
  }

  const amount = match[1];
  const unit = match[2];
  const unitInfo = TIME_UNITS.find(({ aliases }) => aliases.includes(unit));

  if (!unitInfo) {
    return raw;
  }

  return getAgoLabel(`${amount}${unitInfo.short}`, t);
};
