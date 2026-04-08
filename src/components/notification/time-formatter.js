const TIME_UNITS = [
  { aliases: ['minute', 'minutes', 'min', 'm'], short: 'm' },
  { aliases: ['hour', 'hours', 'h'], short: 'h' },
  { aliases: ['day', 'days', 'd'], short: 'd' },
  { aliases: ['week', 'weeks', 'w'], short: 'w' },
  { aliases: ['month', 'months', 'mo'], short: 'mo' },
  { aliases: ['year', 'years', 'y'], short: 'y' },
];

const getRelativeTimeLabel = (value) => {
  const now = Date.now();
  const target = new Date(value).getTime();

  if (Number.isNaN(target)) {
    return null;
  }

  const diffMs = Math.max(now - target, 0);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return 'now';
  if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  if (diffMs < 7 * day) return `${Math.floor(diffMs / day)}d ago`;
  if (diffMs < 30 * day) return `${Math.floor(diffMs / (7 * day))}w ago`;
  if (diffMs < 365 * day) return `${Math.floor(diffMs / (30 * day))}mo ago`;
  return `${Math.floor(diffMs / (365 * day))}y ago`;
};

export const formatNotificationTime = (value) => {
  if (value == null) {
    return '';
  }

  if (value instanceof Date || typeof value === 'number') {
    return getRelativeTimeLabel(value) || String(value);
  }

  if (typeof value !== 'string') {
    return String(value);
  }

  const raw = value.trim();
  if (!raw) return '';

  const relative = getRelativeTimeLabel(raw);
  if (relative) return relative;

  const normalized = raw.toLowerCase();
  if (normalized === 'just now') return 'now';

  const match = normalized.match(
    /^(\d+)\s*(minute|minutes|min|m|hour|hours|h|day|days|d|week|weeks|w|month|months|mo|year|years|y)\s*ago$/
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

  return `${amount}${unitInfo.short} ago`;
};
