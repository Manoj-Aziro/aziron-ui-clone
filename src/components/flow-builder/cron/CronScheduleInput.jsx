import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';

import { CRON_FREQUENCIES, FREQUENCY_OPTIONS, WEEKDAY_OPTIONS } from './constants';
import {
  CronHourSelect,
  CronMinuteSelect,
  CronMonthDaySelect,
  CronTimezoneSelect,
} from './CronScheduleTimeFields';
import {
  buildCronVariablePayload,
  describeSchedule,
  parseCronToSchedule,
  resolveScheduleFromVariable,
  scheduleToCron,
  validateSchedule,
} from './cronScheduleUtils';

export function CronScheduleInput({
  id,
  value,
  rrule,
  timezone,
  disabled = false,
  showTimezone = true,
  onChange,
  onTimezoneChange,
  className,
}) {
  const [schedule, setSchedule] = useState(() =>
    resolveScheduleFromVariable({ cron: value, rrule })
  );
  const [advancedOpen, setAdvancedOpen] = useState(
    () => resolveScheduleFromVariable({ cron: value, rrule }).frequency === CRON_FREQUENCIES.CUSTOM
  );

  const resolvedTimezone = String(timezone || 'UTC');
  const validation = useMemo(
    () => validateSchedule(schedule, showTimezone ? resolvedTimezone : ''),
    [schedule, showTimezone, resolvedTimezone]
  );
  const summary = useMemo(
    () => describeSchedule(schedule, showTimezone ? resolvedTimezone : ''),
    [schedule, showTimezone, resolvedTimezone]
  );
  const fieldInvalid = (field) => !validation.valid && validation.field === field;

  useEffect(() => {
    setSchedule(resolveScheduleFromVariable({ cron: value, rrule }));
    const resolved = resolveScheduleFromVariable({ cron: value, rrule });
    if (resolved.frequency === CRON_FREQUENCIES.CUSTOM) {
      setAdvancedOpen(true);
    }
  }, [value, rrule]);

  const emitChange = (nextSchedule) => {
    const payload = buildCronVariablePayload(nextSchedule, resolvedTimezone);
    const nextValidation = validateSchedule(nextSchedule, showTimezone ? resolvedTimezone : '');
    onChange?.({
      cron: payload.cron,
      rrule: payload.rrule,
      schedule: nextSchedule,
      valid: nextValidation.valid,
      validationMessage: nextValidation.message,
    });
  };

  const updateSchedule = (patch) => {
    const nextSchedule = { ...schedule, ...patch };
    if (nextSchedule.frequency !== CRON_FREQUENCIES.CUSTOM) {
      nextSchedule.rawCron = scheduleToCron(nextSchedule);
    }
    setSchedule(nextSchedule);
    emitChange(nextSchedule);
  };

  const toggleWeekday = (cronDay, checked) => {
    const currentDays = Array.isArray(schedule.daysOfWeek) ? schedule.daysOfWeek : [];
    const nextDays = checked
      ? [...new Set([...currentDays, cronDay])]
      : currentDays.filter((day) => day !== cronDay);

    const sortedDays = [...nextDays].sort((a, b) => a - b);

    updateSchedule({
      frequency: CRON_FREQUENCIES.WEEKLY,
      daysOfWeek: sortedDays,
    });
  };

  const handleFrequencyChange = (frequency) => {
    if (frequency === CRON_FREQUENCIES.WEEKDAYS) {
      updateSchedule({
        frequency,
        daysOfWeek: [1, 2, 3, 4, 5],
      });
      return;
    }

    if (frequency === CRON_FREQUENCIES.WEEKLY && !schedule.daysOfWeek?.length) {
      updateSchedule({
        frequency,
        daysOfWeek: [1],
      });
      return;
    }

    updateSchedule({ frequency });
  };

  const handleRawCronChange = (rawCron) => {
    const parsed = parseCronToSchedule(rawCron);
    const nextSchedule = {
      ...parsed,
      frequency: CRON_FREQUENCIES.CUSTOM,
      rawCron,
    };
    setSchedule(nextSchedule);
    emitChange(nextSchedule);
  };

  const timeControlsDisabled = disabled || schedule.frequency === CRON_FREQUENCIES.CUSTOM;

  return (
    <div className={cn('space-y-4', className)}>
      <RadioGroup
        value={schedule.frequency}
        onValueChange={handleFrequencyChange}
        disabled={disabled}
        className="gap-3"
      >
        {FREQUENCY_OPTIONS.map((option) => (
          <div key={option.value} className="flex items-start gap-2">
            <RadioGroupItem
              value={option.value}
              id={`${id}-${option.value}`}
              className="mt-0.5"
              disabled={disabled}
            />
            <Label
              htmlFor={`${id}-${option.value}`}
              className="text-xs font-normal leading-relaxed"
            >
              {option.label}
            </Label>
          </div>
        ))}
      </RadioGroup>

      {schedule.frequency === CRON_FREQUENCIES.WEEKLY && (
        <div
          className={cn(
            'space-y-2 rounded-md border border-border/70 bg-muted/20 p-3',
            fieldInvalid('days') && 'border-destructive/70'
          )}
        >
          <p className="text-xs font-medium text-foreground">Days</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {WEEKDAY_OPTIONS.map((day) => {
              const checked = schedule.daysOfWeek?.includes(day.cron);
              const dayId = `${id}-day-${day.cron}`;
              return (
                <div key={day.cron} className="flex items-center gap-2">
                  <Checkbox
                    id={dayId}
                    checked={checked}
                    disabled={disabled}
                    onCheckedChange={(nextChecked) => toggleWeekday(day.cron, nextChecked === true)}
                  />
                  <Label htmlFor={dayId} className="text-xs font-normal">
                    {day.label}
                  </Label>
                </div>
              );
            })}
          </div>
          {fieldInvalid('days') && <p className="text-xs text-destructive">{validation.message}</p>}
        </div>
      )}

      {schedule.frequency === CRON_FREQUENCIES.MONTHLY && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor={`${id}-month-day`} className="text-xs font-medium">
              Day of month
            </Label>
            <CronMonthDaySelect
              id={`${id}-month-day`}
              value={schedule.monthDay}
              onChange={(nextValue) => updateSchedule({ monthDay: nextValue })}
              disabled={disabled}
              invalid={fieldInvalid('monthDay')}
            />
            {fieldInvalid('monthDay') && (
              <p className="text-xs text-destructive">{validation.message}</p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor={`${id}-hour`} className="text-xs font-medium">
            Hour
          </Label>
          <CronHourSelect
            id={`${id}-hour`}
            value={schedule.hour}
            onChange={(nextValue) => updateSchedule({ hour: nextValue })}
            disabled={timeControlsDisabled}
            invalid={fieldInvalid('hour')}
          />
          {fieldInvalid('hour') && <p className="text-xs text-destructive">{validation.message}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${id}-minute`} className="text-xs font-medium">
            Minute
          </Label>
          <CronMinuteSelect
            id={`${id}-minute`}
            value={schedule.minute}
            onChange={(nextValue) => updateSchedule({ minute: nextValue })}
            disabled={timeControlsDisabled}
            invalid={fieldInvalid('minute')}
          />
          {fieldInvalid('minute') && (
            <p className="text-xs text-destructive">{validation.message}</p>
          )}
        </div>
      </div>

      {showTimezone && typeof onTimezoneChange === 'function' && (
        <div className="space-y-2">
          <Label htmlFor={`${id}-timezone`} className="text-xs font-medium">
            Timezone
          </Label>
          <CronTimezoneSelect
            id={`${id}-timezone`}
            value={resolvedTimezone}
            onChange={onTimezoneChange}
            disabled={disabled}
            invalid={fieldInvalid('timezone')}
          />
          {fieldInvalid('timezone') && (
            <p className="text-xs text-destructive">{validation.message}</p>
          )}
        </div>
      )}

      {!validation.valid && !validation.field && (
        <p className="text-xs text-destructive">{validation.message}</p>
      )}

      <div className="rounded-md border border-border/70 bg-muted/20 px-3 py-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Schedule preview
        </p>
        <p className="mt-1 text-xs leading-relaxed text-foreground">{summary}</p>
        <p className="mt-2 font-mono text-[11px] text-muted-foreground">
          {scheduleToCron(schedule)}
        </p>
      </div>

      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center justify-between rounded-md border border-dashed border-border px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/30"
            disabled={disabled}
          >
            <span>Advanced cron expression</span>
            <ChevronDown
              className={cn('h-4 w-4 transition-transform', advancedOpen && 'rotate-180')}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3">
          <div className="space-y-2">
            <Label htmlFor={`${id}-raw-cron`} className="text-xs font-medium">
              Cron (minute hour day month weekday)
            </Label>
            <Input
              id={`${id}-raw-cron`}
              value={schedule.rawCron ?? scheduleToCron(schedule)}
              disabled={disabled}
              isError={!validation.valid}
              className="font-mono text-xs"
              onChange={(event) => handleRawCronChange(event.target.value)}
            />
            {!validation.valid && <p className="text-xs text-destructive">{validation.message}</p>}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

CronScheduleInput.propTypes = {
  id: PropTypes.string.isRequired,
  value: PropTypes.string,
  rrule: PropTypes.string,
  timezone: PropTypes.string,
  disabled: PropTypes.bool,
  showTimezone: PropTypes.bool,
  onChange: PropTypes.func,
  onTimezoneChange: PropTypes.func,
  className: PropTypes.string,
};

CronScheduleInput.defaultProps = {
  value: '',
  rrule: '',
  timezone: 'UTC',
  disabled: false,
  showTimezone: true,
  onChange: null,
  onTimezoneChange: null,
  className: '',
};

export default CronScheduleInput;
