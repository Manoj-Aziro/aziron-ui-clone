/** @typedef {'daily' | 'weekdays' | 'weekly' | 'monthly' | 'custom'} CronFrequency */

export const CRON_FREQUENCIES = {
  DAILY: 'daily',
  WEEKDAYS: 'weekdays',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  CUSTOM: 'custom',
};

/** Cron DOW: 0 = Sunday … 6 = Saturday */
export const WEEKDAY_OPTIONS = [
  { cron: 1, label: 'Mon', short: 'M', rrule: 'MO' },
  { cron: 2, label: 'Tue', short: 'T', rrule: 'TU' },
  { cron: 3, label: 'Wed', short: 'W', rrule: 'WE' },
  { cron: 4, label: 'Thu', short: 'T', rrule: 'TH' },
  { cron: 5, label: 'Fri', short: 'F', rrule: 'FR' },
  { cron: 6, label: 'Sat', short: 'S', rrule: 'SA' },
  { cron: 0, label: 'Sun', short: 'S', rrule: 'SU' },
];

export const WEEKDAY_PRESETS = {
  weekdays: [1, 2, 3, 4, 5],
  weekend: [0, 6],
  all: [0, 1, 2, 3, 4, 5, 6],
};

export const FREQUENCY_OPTIONS = [
  { value: CRON_FREQUENCIES.DAILY, label: 'Every day' },
  { value: CRON_FREQUENCIES.WEEKDAYS, label: 'Weekdays (Mon–Fri)' },
  { value: CRON_FREQUENCIES.WEEKLY, label: 'Specific days of the week' },
  { value: CRON_FREQUENCIES.MONTHLY, label: 'Monthly on a day' },
];

export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: String(hour).padStart(2, '0'),
}));

export const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, minute) => ({
  value: String(minute),
  label: String(minute).padStart(2, '0'),
}));

export function getHourOptionLabel(cronHour) {
  const hour = Number(cronHour);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return '00';
  return String(hour).padStart(2, '0');
}

export function getMinuteOptionLabel(minute) {
  const match = MINUTE_OPTIONS.find((option) => option.value === String(minute));
  return match?.label ?? String(Number(minute) || 0).padStart(2, '0');
}

export function buildTimezoneOptions(timezones = getSupportedTimezones()) {
  return timezones.map((zone) => ({ value: zone, label: zone }));
}

export const MONTH_DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => {
  const day = index + 1;
  return { value: String(day), label: String(day).padStart(2, '0') };
});

export function getMonthDayOptionLabel(monthDay) {
  const day = Number(monthDay);
  if (!Number.isFinite(day) || day < 1 || day > 31) return '01';
  return String(day).padStart(2, '0');
}

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function getSupportedTimezones() {
  if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return FALLBACK_TIMEZONES;
    }
  }
  return FALLBACK_TIMEZONES;
}

export function cronDayToRruleWeekday(cronDay) {
  const match = WEEKDAY_OPTIONS.find((option) => option.cron === Number(cronDay));
  return match?.rrule ?? 'MO';
}

export function rruleWeekdayToCronDay(rruleDay) {
  const match = WEEKDAY_OPTIONS.find(
    (option) => option.rrule === String(rruleDay || '').toUpperCase()
  );
  return match?.cron ?? 1;
}
