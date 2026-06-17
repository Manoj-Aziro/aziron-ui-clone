import { useMemo } from 'react';
import PropTypes from 'prop-types';

import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

import {
  HOUR_OPTIONS,
  MINUTE_OPTIONS,
  MONTH_DAY_OPTIONS,
  buildTimezoneOptions,
  getHourOptionLabel,
  getMinuteOptionLabel,
  getMonthDayOptionLabel,
  getSupportedTimezones,
} from './constants';

export function CronHourSelect({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  className,
}) {
  const normalizedValue = String(Number.isFinite(Number(value)) ? Number(value) : 0);
  const selectedLabel = useMemo(() => getHourOptionLabel(normalizedValue), [normalizedValue]);

  return (
    <Select
      value={normalizedValue}
      onValueChange={(nextValue) => onChange?.(Number(nextValue))}
      disabled={disabled}
    >
      <SelectTrigger id={id} showChevron isError={invalid} className={cn('h-9 text-xs', className)}>
        <SelectValue placeholder="00">{selectedLabel || undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {HOUR_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CronMinuteSelect({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  className,
}) {
  const normalizedValue = String(Number.isFinite(Number(value)) ? Number(value) : 0);
  const selectedLabel = useMemo(() => getMinuteOptionLabel(normalizedValue), [normalizedValue]);

  return (
    <Select
      value={normalizedValue}
      onValueChange={(nextValue) => onChange?.(Number(nextValue))}
      disabled={disabled}
    >
      <SelectTrigger id={id} showChevron isError={invalid} className={cn('h-9 text-xs', className)}>
        <SelectValue placeholder="00">{selectedLabel || undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {MINUTE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CronMonthDaySelect({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  className,
}) {
  const normalizedValue = String(Number.isFinite(Number(value)) ? Number(value) : 1);
  const selectedLabel = useMemo(() => getMonthDayOptionLabel(normalizedValue), [normalizedValue]);

  return (
    <Select
      value={normalizedValue}
      onValueChange={(nextValue) => onChange?.(Number(nextValue))}
      disabled={disabled}
    >
      <SelectTrigger id={id} showChevron isError={invalid} className={cn('h-9 text-xs', className)}>
        <SelectValue placeholder="01">{selectedLabel || undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {MONTH_DAY_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CronTimezoneSelect({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  className,
}) {
  const resolvedTimezone = String(value || 'UTC');
  const timezoneOptions = useMemo(() => {
    const zones = getSupportedTimezones();
    const options = buildTimezoneOptions(zones);
    if (!zones.includes(resolvedTimezone)) {
      return [{ value: resolvedTimezone, label: resolvedTimezone }, ...options];
    }
    return options;
  }, [resolvedTimezone]);

  return (
    <EntitySearchSelect
      id={id}
      value={resolvedTimezone}
      onValueChange={onChange}
      options={timezoneOptions}
      placeholder="Select timezone"
      searchPlaceholder="Search timezone..."
      emptyText="No timezone found"
      disabled={disabled}
      className={cn(
        'h-9 text-xs',
        invalid && 'border-destructive focus-visible:ring-destructive',
        className
      )}
    />
  );
}

CronHourSelect.propTypes = {
  id: PropTypes.string,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  invalid: PropTypes.bool,
  className: PropTypes.string,
};

CronMinuteSelect.propTypes = {
  id: PropTypes.string,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  invalid: PropTypes.bool,
  className: PropTypes.string,
};

CronMonthDaySelect.propTypes = {
  id: PropTypes.string,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  invalid: PropTypes.bool,
  className: PropTypes.string,
};

CronTimezoneSelect.propTypes = {
  id: PropTypes.string,
  value: PropTypes.string,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  invalid: PropTypes.bool,
  className: PropTypes.string,
};
