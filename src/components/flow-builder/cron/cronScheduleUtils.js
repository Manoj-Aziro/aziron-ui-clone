import { Frequency, RRule } from 'rrule';
import cronstrue from 'cronstrue';

import { preparePeopleVariableForBackend } from '../people/peopleVariableUtils';
import {
  CRON_FREQUENCIES,
  WEEKDAY_OPTIONS,
  WEEKDAY_PRESETS,
  cronDayToRruleWeekday,
  rruleWeekdayToCronDay,
} from './constants';

/** @typedef {import('./constants').CronFrequency} CronFrequency */

/**
 * @typedef {Object} CronSchedule
 * @property {CronFrequency} frequency
 * @property {number} minute
 * @property {number} hour
 * @property {number[]} daysOfWeek Cron DOW values (0=Sun)
 * @property {number} monthDay 1–31
 * @property {string} [rawCron]
 */

const DEFAULT_SCHEDULE = {
  frequency: CRON_FREQUENCIES.WEEKDAYS,
  minute: 0,
  hour: 10,
  daysOfWeek: [...WEEKDAY_PRESETS.weekdays],
  monthDay: 1,
  rawCron: '0 10 * * 1-5',
};

const RRULE_WEEKDAY_MAP = {
  MO: RRule.MO,
  TU: RRule.TU,
  WE: RRule.WE,
  TH: RRule.TH,
  FR: RRule.FR,
  SA: RRule.SA,
  SU: RRule.SU,
};

function createDefaultSchedule(overrides = {}) {
  return { ...DEFAULT_SCHEDULE, ...overrides };
}

function resolveTimezoneVariableName(variable) {
  if (!variable?.name) return null;
  if (variable.timezone_variable) return String(variable.timezone_variable);

  const name = String(variable.name);
  if (name.endsWith('_expression')) {
    return name.replace(/_expression$/, '_timezone');
  }
  if (name.endsWith('_cron')) {
    return `${name}_timezone`;
  }
  return `${name}_timezone`;
}

export function findTimezoneVariable(variable, allVariables = []) {
  const timezoneName = resolveTimezoneVariableName(variable);
  if (!timezoneName) return null;
  return (Array.isArray(allVariables) ? allVariables : []).find(
    (item) => item?.name === timezoneName
  );
}

export function getTimezoneValue(variable, allVariables = [], fallback = 'UTC') {
  const timezoneVariable = findTimezoneVariable(variable, allVariables);
  if (!timezoneVariable) return fallback;
  return (
    timezoneVariable.value ??
    timezoneVariable.default_value ??
    timezoneVariable.defaultValue ??
    fallback
  );
}

function parseNumericField(field, fallback) {
  const parsed = Number.parseInt(String(field), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function expandCronRange(field) {
  const trimmed = String(field || '').trim();
  if (!trimmed || trimmed === '*') return null;

  if (/^\d+$/.test(trimmed)) {
    return [Number.parseInt(trimmed, 10)];
  }

  if (/^\d+-\d+$/.test(trimmed)) {
    const [start, end] = trimmed.split('-').map((part) => Number.parseInt(part, 10));
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const values = [];
    for (let current = start; current <= end; current += 1) {
      values.push(current);
    }
    return values;
  }

  if (trimmed.includes(',')) {
    return trimmed
      .split(',')
      .map((part) => Number.parseInt(part.trim(), 10))
      .filter((value) => Number.isFinite(value));
  }

  return null;
}

function arraysEqual(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
    return false;
  }
  const sortedLeft = [...left].sort((a, b) => a - b);
  const sortedRight = [...right].sort((a, b) => a - b);
  return sortedLeft.every((value, index) => value === sortedRight[index]);
}

/**
 * Parse a 5-field cron string into a friendly schedule model.
 * Unsupported patterns fall back to `custom` and preserve rawCron.
 * @param {string} cronExpression
 * @returns {CronSchedule}
 */
export function parseCronToSchedule(cronExpression) {
  const rawCron = String(cronExpression || '').trim();
  if (!rawCron) {
    return createDefaultSchedule({ rawCron: DEFAULT_SCHEDULE.rawCron });
  }

  const parts = rawCron.split(/\s+/);
  if (parts.length !== 5) {
    return createDefaultSchedule({ frequency: CRON_FREQUENCIES.CUSTOM, rawCron });
  }

  const [minuteField, hourField, dayOfMonthField, monthField, dayOfWeekField] = parts;
  const minute = parseNumericField(minuteField, DEFAULT_SCHEDULE.minute);
  const hour = parseNumericField(hourField, DEFAULT_SCHEDULE.hour);

  if (monthField !== '*') {
    return createDefaultSchedule({
      frequency: CRON_FREQUENCIES.CUSTOM,
      minute,
      hour,
      rawCron,
    });
  }

  const dayOfMonthValues = expandCronRange(dayOfMonthField);
  const dayOfWeekValues = expandCronRange(dayOfWeekField);

  if (dayOfMonthField !== '*' && dayOfMonthValues?.length === 1 && dayOfWeekField === '*') {
    return createDefaultSchedule({
      frequency: CRON_FREQUENCIES.MONTHLY,
      minute,
      hour,
      monthDay: dayOfMonthValues[0],
      rawCron,
    });
  }

  if (dayOfMonthField === '*' && dayOfWeekField === '*') {
    return createDefaultSchedule({
      frequency: CRON_FREQUENCIES.DAILY,
      minute,
      hour,
      rawCron,
    });
  }

  if (
    dayOfMonthField === '*' &&
    dayOfWeekValues &&
    arraysEqual(dayOfWeekValues, WEEKDAY_PRESETS.weekdays)
  ) {
    return createDefaultSchedule({
      frequency: CRON_FREQUENCIES.WEEKDAYS,
      minute,
      hour,
      daysOfWeek: [...WEEKDAY_PRESETS.weekdays],
      rawCron,
    });
  }

  if (dayOfMonthField === '*' && dayOfWeekValues?.length) {
    return createDefaultSchedule({
      frequency: CRON_FREQUENCIES.WEEKLY,
      minute,
      hour,
      daysOfWeek: dayOfWeekValues,
      rawCron,
    });
  }

  return createDefaultSchedule({
    frequency: CRON_FREQUENCIES.CUSTOM,
    minute,
    hour,
    rawCron,
  });
}

/**
 * @param {CronSchedule} schedule
 * @returns {string}
 */
export function scheduleToCron(schedule) {
  if (schedule.frequency === CRON_FREQUENCIES.CUSTOM) {
    return String(schedule.rawCron || '').trim();
  }

  const minute = Number(schedule.minute);
  const hour = Number(schedule.hour);
  const safeMinute = Number.isFinite(minute) ? minute : 0;
  const safeHour = Number.isFinite(hour) ? hour : 0;

  switch (schedule.frequency) {
    case CRON_FREQUENCIES.DAILY:
      return `${safeMinute} ${safeHour} * * *`;
    case CRON_FREQUENCIES.WEEKDAYS:
      return `${safeMinute} ${safeHour} * * 1-5`;
    case CRON_FREQUENCIES.WEEKLY: {
      const days = Array.isArray(schedule.daysOfWeek) ? schedule.daysOfWeek : [];
      const normalizedDays = [...new Set(days.filter((day) => Number.isFinite(day)))].sort(
        (a, b) => a - b
      );
      if (normalizedDays.length === 0) {
        return `${safeMinute} ${safeHour} * * 1`;
      }
      return `${safeMinute} ${safeHour} * * ${normalizedDays.join(',')}`;
    }
    case CRON_FREQUENCIES.MONTHLY: {
      const monthDay = Number(schedule.monthDay);
      const safeMonthDay = Number.isFinite(monthDay) ? Math.min(31, Math.max(1, monthDay)) : 1;
      return `${safeMinute} ${safeHour} ${safeMonthDay} * *`;
    }
    default:
      return String(schedule.rawCron || DEFAULT_SCHEDULE.rawCron).trim();
  }
}

function scheduleFrequencyToRRule(schedule) {
  switch (schedule.frequency) {
    case CRON_FREQUENCIES.DAILY:
      return Frequency.DAILY;
    case CRON_FREQUENCIES.WEEKDAYS:
    case CRON_FREQUENCIES.WEEKLY:
      return Frequency.WEEKLY;
    case CRON_FREQUENCIES.MONTHLY:
      return Frequency.MONTHLY;
    default:
      return null;
  }
}

/**
 * @param {CronSchedule} schedule
 * @param {string} [timezone]
 * @returns {string|null}
 */
function scheduleToRrule(schedule, timezone = 'UTC') {
  const freq = scheduleFrequencyToRRule(schedule);
  if (!freq) return null;

  /** @type {import('rrule').Options} */
  const options = {
    freq,
    byhour: [Number(schedule.hour) || 0],
    byminute: [Number(schedule.minute) || 0],
  };

  if (timezone) {
    options.tzid = timezone;
  }

  if (freq === Frequency.WEEKLY) {
    const days =
      schedule.frequency === CRON_FREQUENCIES.WEEKDAYS
        ? WEEKDAY_PRESETS.weekdays
        : schedule.daysOfWeek;
    options.byweekday = (Array.isArray(days) ? days : [])
      .map((day) => RRULE_WEEKDAY_MAP[cronDayToRruleWeekday(day)])
      .filter(Boolean);
  }

  if (freq === Frequency.MONTHLY) {
    options.bymonthday = [Number(schedule.monthDay) || 1];
  }

  return new RRule(options).toString();
}

function rruleWeekdayIndexToCronDay(weekdayIndex) {
  const index = Number(weekdayIndex);
  if (!Number.isFinite(index)) return 1;
  if (index === 6) return 0;
  return index + 1;
}

/**
 * @param {string} rruleString
 * @returns {CronSchedule|null}
 */
function parseRruleToSchedule(rruleString) {
  const trimmed = String(rruleString || '').trim();
  if (!trimmed) return null;

  try {
    const rule = RRule.fromString(trimmed);
    const options = rule.options;
    const hour = Array.isArray(options.byhour) ? options.byhour[0] : options.byhour;
    const minute = Array.isArray(options.byminute) ? options.byminute[0] : options.byminute;

    if (options.freq === Frequency.DAILY) {
      return createDefaultSchedule({
        frequency: CRON_FREQUENCIES.DAILY,
        hour: Number(hour) || 0,
        minute: Number(minute) || 0,
      });
    }

    if (options.freq === Frequency.MONTHLY) {
      const monthDay = Array.isArray(options.bymonthday)
        ? options.bymonthday[0]
        : options.bymonthday;
      return createDefaultSchedule({
        frequency: CRON_FREQUENCIES.MONTHLY,
        hour: Number(hour) || 0,
        minute: Number(minute) || 0,
        monthDay: Number(monthDay) || 1,
      });
    }

    if (options.freq === Frequency.WEEKLY) {
      const weekdays = (Array.isArray(options.byweekday) ? options.byweekday : [options.byweekday])
        .filter((value) => value != null)
        .map((value) => {
          if (typeof value === 'number') return rruleWeekdayIndexToCronDay(value);
          if (typeof value === 'object' && value?.weekday != null) {
            return rruleWeekdayIndexToCronDay(value.weekday);
          }
          return rruleWeekdayToCronDay(String(value));
        });

      const normalizedDays = [...new Set(weekdays)].sort((a, b) => a - b);
      const frequency = arraysEqual(normalizedDays, WEEKDAY_PRESETS.weekdays)
        ? CRON_FREQUENCIES.WEEKDAYS
        : CRON_FREQUENCIES.WEEKLY;

      return createDefaultSchedule({
        frequency,
        hour: Number(hour) || 0,
        minute: Number(minute) || 0,
        daysOfWeek: normalizedDays.length ? normalizedDays : [...WEEKDAY_PRESETS.weekdays],
      });
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Prefer stored RRULE when present, otherwise parse cron.
 * @param {{ cron?: string, rrule?: string }} input
 * @returns {CronSchedule}
 */
export function resolveScheduleFromVariable(input = {}) {
  const cron = String(input.cron || '').trim();
  if (cron) {
    const schedule = parseCronToSchedule(cron);
    return { ...schedule, rawCron: cron };
  }

  const fromRrule = input.rrule?.trim() ? parseRruleToSchedule(input.rrule) : null;
  if (fromRrule) {
    return { ...fromRrule, rawCron: String(scheduleToCron(fromRrule)).trim() };
  }

  return createDefaultSchedule();
}

export function describeCronExpression(cronExpression) {
  const trimmed = String(cronExpression || '').trim();
  if (!trimmed) return 'No schedule configured';
  try {
    return cronstrue.toString(trimmed, { use24HourTimeFormat: false });
  } catch {
    return trimmed;
  }
}

export function describeSchedule(schedule, timezone) {
  const cron = scheduleToCron(schedule);
  const cronDescription = describeCronExpression(cron);
  return timezone ? `${cronDescription} (${timezone})` : cronDescription;
}

export function isValidTimezone(timezone) {
  const trimmed = String(timezone || '').trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

const validScheduleResult = () => ({ valid: true, message: '', field: '' });

const invalidScheduleResult = (message, field) => ({ valid: false, message, field });

const validateTimezone = (timezone) =>
  timezone && !isValidTimezone(timezone)
    ? invalidScheduleResult('Select a valid timezone.', 'timezone')
    : null;

const validateStandardSchedule = (schedule, timezone) => {
  const hour = Number(schedule.hour);
  const minute = Number(schedule.minute);

  if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
    return invalidScheduleResult('Select a valid hour.', 'hour');
  }

  if (!Number.isFinite(minute) || minute < 0 || minute > 59) {
    return invalidScheduleResult('Select a valid minute.', 'minute');
  }

  if (schedule.frequency === CRON_FREQUENCIES.WEEKLY && !schedule.daysOfWeek?.length) {
    return invalidScheduleResult('Select at least one day of the week.', 'days');
  }

  if (schedule.frequency === CRON_FREQUENCIES.MONTHLY) {
    const monthDay = Number(schedule.monthDay);
    if (!Number.isFinite(monthDay) || monthDay < 1 || monthDay > 31) {
      return invalidScheduleResult('Select a valid day of the month.', 'monthDay');
    }
  }

  return validateTimezone(timezone) || validScheduleResult();
};

const validateCustomCronSchedule = (schedule, timezone) => {
  const rawCron = String(schedule.rawCron || '').trim();
  if (!rawCron) {
    return invalidScheduleResult('Enter a cron expression.', 'cron');
  }

  const parts = rawCron.split(/\s+/);
  if (parts.length !== 5) {
    return invalidScheduleResult(
      'Cron must use five fields (minute hour day month weekday).',
      'cron'
    );
  }

  try {
    cronstrue.toString(rawCron);
  } catch {
    return invalidScheduleResult('Enter a valid cron expression.', 'cron');
  }

  return validateTimezone(timezone) || validScheduleResult();
};

export function validateSchedule(schedule, timezone = '') {
  return schedule.frequency === CRON_FREQUENCIES.CUSTOM
    ? validateCustomCronSchedule(schedule, timezone)
    : validateStandardSchedule(schedule, timezone);
}

export function buildCronVariablePayload(schedule, timezone) {
  const cron = scheduleToCron(schedule);
  const rrule = scheduleToRrule(schedule, timezone);
  return { cron, rrule };
}

export function getCronVariableExpression(variable) {
  const raw =
    variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? variable?.default ?? '';
  const cron = String(raw).trim();
  return cron || DEFAULT_SCHEDULE.rawCron;
}

export function prepareCronVariableForBackend(
  variable,
  { syncDefaultValue = false, allVariables = [] } = {}
) {
  const schedule = resolveScheduleFromVariable({
    cron: getCronVariableExpression(variable),
    rrule: variable?.rrule || variable?.schedule_rrule,
  });
  const cronExpression = scheduleToCron(schedule);
  const timezone = getTimezoneValue(variable, allVariables, 'UTC');
  const rrule = scheduleToRrule(schedule, timezone) ?? variable?.rrule ?? '';

  const next = {
    ...variable,
    type: 'cron',
    value: cronExpression,
    rrule,
  };

  if (syncDefaultValue) {
    next.default_value = cronExpression;
    if (Object.prototype.hasOwnProperty.call(variable, 'default')) {
      next.default = cronExpression;
    }
  } else if (next.value && (next.default_value == null || next.default_value === '')) {
    next.default_value = cronExpression;
  }

  return next;
}

export function prepareFlowVariablesForBackend(variables, { syncDefaultValue = false } = {}) {
  if (!Array.isArray(variables)) return [];

  return variables.map((variable) => {
    const type = String(variable?.type || '')
      .trim()
      .toLowerCase();
    if (type === 'cron') {
      return prepareCronVariableForBackend(variable, { syncDefaultValue, allVariables: variables });
    }
    if (type === 'people') {
      return preparePeopleVariableForBackend(variable, { syncDefaultValue });
    }
    return variable;
  });
}

export function hydrateFlowVariableDefaults(variables) {
  if (!Array.isArray(variables)) return [];

  return variables.map((variable) => {
    const type = String(variable?.type || '')
      .trim()
      .toLowerCase();
    if (type === 'cron') {
      return prepareCronVariableForBackend(variable, {
        syncDefaultValue: false,
        allVariables: variables,
      });
    }
    if (type === 'people') {
      return preparePeopleVariableForBackend(variable, { syncDefaultValue: false });
    }
    return variable;
  });
}
