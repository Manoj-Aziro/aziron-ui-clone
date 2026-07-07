import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ChevronDown, Save } from 'lucide-react';

import { CronScheduleInput } from '../cron/CronScheduleInput';
import {
  buildCronVariablePayload,
  findTimezoneVariable,
  getCronVariableExpression,
  getTimezoneValue,
  validateSchedule,
  resolveScheduleFromVariable,
  prepareFlowVariablesForBackend,
} from '../cron/cronScheduleUtils';
import { PeopleVariableInput } from '../people/PeopleVariableInput';
import { getPeopleVariableEmails, validatePeopleEmails } from '../people/peopleVariableUtils';

const EMPTY_VARIABLES = [];
const variablePropType = PropTypes.object;

const normalizeType = (type) => {
  const normalized = String(type || '')
    .trim()
    .toLowerCase();
  if (normalized === 'bool') return 'boolean';
  if (['string', 'number', 'boolean', 'object', 'array', 'cron', 'people'].includes(normalized)) {
    return normalized;
  }
  return 'string';
};

const isMutable = (variable) => variable?.mutable !== false;

const stringifyJsonValue = (value, type) => {
  if (value === undefined || value === null || value === '') {
    return type === 'array' ? '[]' : '{}';
  }

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return type === 'array' ? '[]' : '{}';
  }
};

const parseArrayDraftValue = (rawValue) => {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed) {
    return [];
  }

  if (trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      throw new TypeError('Expected JSON array.');
    }
    return parsed;
  }

  if (trimmed.startsWith('{')) {
    JSON.parse(trimmed);
    throw new TypeError('Expected JSON array.');
  }

  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const getVariableValue = (variable) =>
  variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';

const getVariableSortRank = (variable) => {
  if (normalizeType(variable?.type) === 'cron') {
    return 0;
  }

  if (isMutable(variable)) {
    return 1;
  }

  return 2;
};

const sortVariables = (variables) =>
  variables
    .map((variable, index) => ({ variable, index }))
    .sort((a, b) => {
      const aRank = getVariableSortRank(a.variable);
      const bRank = getVariableSortRank(b.variable);
      if (aRank !== bRank) return aRank - bRank;
      return a.index - b.index;
    })
    .map(({ variable }) => variable);

const getInitialDraftValue = (variable) => {
  const type = normalizeType(variable?.type);
  const value = getVariableValue(variable);

  if (type === 'object' || type === 'array') {
    return stringifyJsonValue(value, type);
  }

  if (type === 'cron') {
    return String(value);
  }

  if (type === 'people') {
    return JSON.stringify(getPeopleVariableEmails(variable));
  }

  return String(value);
};

const buildDraftValues = (variables) => {
  const nextDrafts = {};
  variables.forEach((variable) => {
    nextDrafts[variable.name] = getInitialDraftValue(variable);
  });

  return nextDrafts;
};

const getCurrentVariables = (latestVariables, safeVariables) => {
  if (latestVariables.length) {
    return latestVariables;
  }

  return safeVariables;
};

const updateVariableValue = (variables, variableName, nextValue) =>
  variables.map((variable) => {
    if (variable?.name === variableName) {
      return { ...variable, value: nextValue };
    }
    return variable;
  });

const updateVariablesBatch = (variables, updatesByName) =>
  variables.map((variable) => {
    const patch = updatesByName[variable?.name];
    return patch ? { ...variable, ...patch } : variable;
  });

const hasBlockingErrors = (errors) => Object.values(errors).some(Boolean);

const parseJsonDraftValue = (rawValue, type) => {
  if (type === 'array') {
    return parseArrayDraftValue(rawValue);
  }

  return JSON.parse(rawValue);
};

const getSubmitButtonLabel = (isSubmitting) => {
  if (isSubmitting) {
    return 'Saving...';
  }

  return 'Submit values';
};

const getTimezoneDraftPatch = (timezoneVariable, timezone) => {
  if (timezoneVariable?.name) {
    return { [timezoneVariable.name]: String(timezone ?? '') };
  }

  return {};
};

const getPeopleValidationMessage = (validation, payload) => {
  if (validation.valid) {
    return '';
  }

  return payload?.validationMessage || validation.message;
};

const getJsonErrorMessage = (error) => {
  if (error instanceof SyntaxError) {
    return 'Enter valid JSON.';
  }

  return error?.message || 'Enter valid JSON.';
};

const PeopleVariableField = memo(function PeopleVariableField({
  variableName,
  emails,
  inputId,
  mutable,
  invalid,
  onPeopleChangeByName,
}) {
  const handleChange = useCallback(
    (payload) => onPeopleChangeByName(variableName, payload),
    [onPeopleChangeByName, variableName]
  );

  return (
    <PeopleVariableInput
      id={inputId}
      value={emails}
      disabled={!mutable}
      invalid={invalid}
      onChange={handleChange}
    />
  );
});

PeopleVariableField.propTypes = {
  variableName: PropTypes.string.isRequired,
  emails: PropTypes.arrayOf(PropTypes.string),
  inputId: PropTypes.string.isRequired,
  mutable: PropTypes.bool,
  invalid: PropTypes.bool,
  onPeopleChangeByName: PropTypes.func.isRequired,
};

PeopleVariableField.defaultProps = {
  emails: [],
  mutable: true,
  invalid: false,
};

const getFallbackInputClassName = (type) => {
  if (type === 'cron') {
    return 'font-mono text-xs';
  }

  return undefined;
};

const getFallbackInputPlaceholder = (type) => {
  if (type === 'cron') {
    return '0 10 * * 1-5';
  }

  return undefined;
};

const getIsLongString = ({ type, value }) => {
  if (type !== 'string') {
    return false;
  }

  const textValue = String(value);
  return textValue.length > 72 || textValue.includes('\n');
};

function VariableControl({
  booleanValue,
  draftValue,
  error,
  handleCronChange,
  handleCronTimezoneChange,
  handleJsonBlur,
  handleJsonChange,
  handleNumberChange,
  handlePeopleChange,
  handleBooleanChange,
  handleStringChange,
  inputId,
  isLongString,
  mutable,
  safeVariables,
  type,
  variable,
}) {
  if (type === 'cron') {
    return (
      <CronScheduleInput
        id={inputId}
        value={getCronVariableExpression(variable)}
        rrule={String(variable?.rrule || variable?.schedule_rrule || '')}
        timezone={getTimezoneValue(variable, safeVariables, 'UTC')}
        disabled={!mutable}
        showTimezone={Boolean(findTimezoneVariable(variable, safeVariables))}
        onChange={(payload) => handleCronChange(variable, payload)}
        onTimezoneChange={(nextTimezone) => handleCronTimezoneChange(variable, nextTimezone)}
      />
    );
  }

  if (type === 'people') {
    return (
      <PeopleVariableField
        variableName={variable.name}
        emails={getPeopleVariableEmails(variable)}
        inputId={inputId}
        mutable={mutable}
        invalid={error !== ''}
        onPeopleChangeByName={handlePeopleChange}
      />
    );
  }

  if (type === 'boolean') {
    return (
      <div className="flex items-center gap-2">
        <Switch
          id={inputId}
          checked={booleanValue}
          disabled={!mutable}
          aria-label={`${variable.name} value`}
          onCheckedChange={(checked) => handleBooleanChange(variable, checked === true)}
        />
        <span className="text-xs text-muted-foreground">{booleanValue ? 'true' : 'false'}</span>
      </div>
    );
  }

  if (type === 'number') {
    return (
      <Input
        id={inputId}
        type="number"
        value={draftValue}
        disabled={!mutable}
        isError={error !== ''}
        onChange={(event) => handleNumberChange(variable, event.target.value)}
      />
    );
  }

  if (type === 'object' || type === 'array') {
    return (
      <Textarea
        id={inputId}
        value={draftValue}
        disabled={!mutable}
        isError={error !== ''}
        className="min-h-28 font-mono text-xs"
        onChange={(event) => handleJsonChange(variable, event.target.value, type)}
        onBlur={() => handleJsonBlur(variable)}
      />
    );
  }

  if (isLongString) {
    return (
      <Textarea
        id={inputId}
        value={draftValue}
        disabled={!mutable}
        className="min-h-24 text-xs"
        onChange={(event) => handleStringChange(variable, event.target.value)}
      />
    );
  }

  return (
    <Input
      id={inputId}
      value={draftValue}
      disabled={!mutable}
      className={getFallbackInputClassName(type)}
      placeholder={getFallbackInputPlaceholder(type)}
      onChange={(event) => handleStringChange(variable, event.target.value)}
    />
  );
}

VariableControl.propTypes = {
  booleanValue: PropTypes.bool,
  draftValue: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  error: PropTypes.string,
  handleCronChange: PropTypes.func.isRequired,
  handleCronTimezoneChange: PropTypes.func.isRequired,
  handleJsonBlur: PropTypes.func.isRequired,
  handleJsonChange: PropTypes.func.isRequired,
  handleNumberChange: PropTypes.func.isRequired,
  handlePeopleChange: PropTypes.func.isRequired,
  handleBooleanChange: PropTypes.func.isRequired,
  handleStringChange: PropTypes.func.isRequired,
  inputId: PropTypes.string.isRequired,
  isLongString: PropTypes.bool,
  mutable: PropTypes.bool,
  safeVariables: PropTypes.arrayOf(variablePropType).isRequired,
  type: PropTypes.string.isRequired,
  variable: variablePropType.isRequired,
};

VariableControl.defaultProps = {
  booleanValue: false,
  draftValue: '',
  error: '',
  isLongString: false,
  mutable: true,
};

function FlowVariableRow({
  draftValue,
  error,
  handleCronChange,
  handleCronTimezoneChange,
  handleJsonBlur,
  handleJsonChange,
  handleNumberChange,
  handlePeopleChange,
  handleBooleanChange,
  handleStringChange,
  safeVariables,
  variable,
}) {
  const type = normalizeType(variable?.type);
  const mutable = isMutable(variable);
  const value = getVariableValue(variable);
  const description = String(variable?.description || '').trim();
  const inputId = `flow-variable-${variable.name}`;
  const booleanValue = Boolean(value);
  const isLongString = getIsLongString({ type, value });

  return (
    <div key={variable.name} className="space-y-3 px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Label htmlFor={inputId} className="break-words text-xs font-semibold">
            {variable.name}
          </Label>
          {description && (
            <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {variable?.required && (
            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
              Required
            </Badge>
          )}
          <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
            {type}
          </Badge>
          {!mutable && (
            <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
              Read-only
            </Badge>
          )}
        </div>
      </div>

      <VariableControl
        booleanValue={booleanValue}
        draftValue={draftValue}
        error={error}
        handleCronChange={handleCronChange}
        handleCronTimezoneChange={handleCronTimezoneChange}
        handleJsonBlur={handleJsonBlur}
        handleJsonChange={handleJsonChange}
        handleNumberChange={handleNumberChange}
        handlePeopleChange={handlePeopleChange}
        handleBooleanChange={handleBooleanChange}
        handleStringChange={handleStringChange}
        inputId={inputId}
        isLongString={isLongString}
        mutable={mutable}
        safeVariables={safeVariables}
        type={type}
        variable={variable}
      />

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

FlowVariableRow.propTypes = {
  draftValue: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  error: PropTypes.string,
  handleCronChange: PropTypes.func.isRequired,
  handleCronTimezoneChange: PropTypes.func.isRequired,
  handleJsonBlur: PropTypes.func.isRequired,
  handleJsonChange: PropTypes.func.isRequired,
  handleNumberChange: PropTypes.func.isRequired,
  handlePeopleChange: PropTypes.func.isRequired,
  handleBooleanChange: PropTypes.func.isRequired,
  handleStringChange: PropTypes.func.isRequired,
  safeVariables: PropTypes.arrayOf(variablePropType).isRequired,
  variable: variablePropType.isRequired,
};

FlowVariableRow.defaultProps = {
  draftValue: '',
  error: '',
};

export function FlowVariablesPanel({
  variables,
  onVariablesChange,
  onSubmitVariables,
  className,
  defaultOpen = true,
}) {
  const safeVariables = Array.isArray(variables) ? variables : EMPTY_VARIABLES;
  const sortedVariables = useMemo(() => sortVariables(safeVariables), [safeVariables]);
  const variablesSyncKey = useMemo(
    () =>
      JSON.stringify(
        safeVariables.map((variable) => ({
          name: variable?.name,
          type: normalizeType(variable?.type),
          value: getVariableValue(variable),
          default_value: variable?.default_value,
          rrule: variable?.rrule,
        }))
      ),
    [safeVariables]
  );
  const latestVariablesRef = useRef(safeVariables);
  const [draftValues, setDraftValues] = useState({});
  const [errors, setErrors] = useState({});
  const [open, setOpen] = useState(defaultOpen);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    latestVariablesRef.current = safeVariables;
    setDraftValues(buildDraftValues(safeVariables));
    setErrors({});
  }, [variablesSyncKey, safeVariables]);

  const handleValueChange = useCallback(
    (variable, nextValue) => {
      const nextVariables = updateVariableValue(
        latestVariablesRef.current.length ? latestVariablesRef.current : safeVariables,
        variable.name,
        nextValue
      );
      latestVariablesRef.current = nextVariables;
      onVariablesChange(nextVariables);
    },
    [onVariablesChange, safeVariables]
  );

  const handleCronChange = (variable, payload) => {
    const baseVariables = getCurrentVariables(latestVariablesRef.current, safeVariables);
    const timezoneVariable = findTimezoneVariable(variable, baseVariables);
    const timezone = getTimezoneValue(variable, baseVariables, 'UTC');
    const schedule =
      payload?.schedule ||
      resolveScheduleFromVariable({
        cron: payload?.cron,
        rrule: payload?.rrule,
      });
    const validation = validateSchedule(schedule, timezoneVariable ? timezone : '');
    const updatesByName = {
      [variable.name]: {
        value: payload?.cron ?? '',
        rrule: payload?.rrule ?? '',
      },
    };

    const nextVariables = updateVariablesBatch(baseVariables, updatesByName);
    latestVariablesRef.current = nextVariables;
    setDraftValues((current) => ({
      ...current,
      [variable.name]: String(payload?.cron ?? ''),
      ...getTimezoneDraftPatch(timezoneVariable, timezone),
    }));
    setErrors((current) => ({
      ...current,
      [variable.name]: validation.valid ? '' : validation.message,
    }));
    onVariablesChange(nextVariables);
  };

  const handlePeopleChange = useCallback(
    (variableName, payload) => {
      const variable =
        latestVariablesRef.current.find((entry) => entry?.name === variableName) ||
        safeVariables.find((entry) => entry?.name === variableName);
      if (!variable) return;

      const emails = Array.isArray(payload?.emails) ? payload.emails : [];
      const validation = validatePeopleEmails(emails);
      handleValueChange(variable, emails);
      setDraftValues((current) => ({
        ...current,
        [variableName]: JSON.stringify(emails),
      }));
      setErrors((current) => ({
        ...current,
        [variableName]: getPeopleValidationMessage(validation, payload),
      }));
    },
    [handleValueChange, safeVariables]
  );

  const handleCronTimezoneChange = (variable, nextTimezone) => {
    const baseVariables = getCurrentVariables(latestVariablesRef.current, safeVariables);
    const timezoneVariable = findTimezoneVariable(variable, baseVariables);
    if (!timezoneVariable?.name) return;

    const schedule = resolveScheduleFromVariable({
      cron: getVariableValue(variable),
      rrule: variable?.rrule || variable?.schedule_rrule,
    });
    const validation = validateSchedule(schedule, nextTimezone);
    const payload = buildCronVariablePayload(schedule, nextTimezone);
    const updatesByName = {
      [variable.name]: {
        value: payload.cron,
        rrule: payload.rrule ?? '',
      },
      [timezoneVariable.name]: { value: nextTimezone },
    };

    const nextVariables = updateVariablesBatch(baseVariables, updatesByName);
    latestVariablesRef.current = nextVariables;
    setDraftValues((current) => ({
      ...current,
      [variable.name]: String(payload.cron),
      [timezoneVariable.name]: String(nextTimezone ?? ''),
    }));
    setErrors((current) => ({
      ...current,
      [variable.name]: validation.valid ? '' : validation.message,
    }));
    onVariablesChange(nextVariables);
  };

  const handleNumberChange = (variable, rawValue) => {
    setDraftValues((current) => ({ ...current, [variable.name]: rawValue }));

    if (rawValue === '') {
      setErrors((current) => ({ ...current, [variable.name]: '' }));
      handleValueChange(variable, '');
      return;
    }

    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      setErrors((current) => ({ ...current, [variable.name]: 'Enter a valid number.' }));
      return;
    }

    setErrors((current) => ({ ...current, [variable.name]: '' }));
    handleValueChange(variable, parsed);
  };

  const handleJsonChange = (variable, rawValue, type) => {
    setDraftValues((current) => ({ ...current, [variable.name]: rawValue }));

    try {
      const parsed = parseJsonDraftValue(rawValue, type);

      if (
        type === 'object' &&
        (Array.isArray(parsed) || parsed === null || typeof parsed !== 'object')
      ) {
        throw new TypeError('Expected JSON object.');
      }
      setErrors((current) => ({ ...current, [variable.name]: '' }));
      handleValueChange(variable, parsed);
    } catch (error) {
      const message = getJsonErrorMessage(error);
      setErrors((current) => ({
        ...current,
        [variable.name]: message,
      }));
    }
  };

  const handleJsonBlur = (variable) => {
    if (errors[variable.name]) return;

    const type = normalizeType(variable?.type);
    try {
      const parsed = parseJsonDraftValue(draftValues[variable.name], type);
      setDraftValues((current) => ({
        ...current,
        [variable.name]: JSON.stringify(parsed, null, 2),
      }));
    } catch {
      setErrors((current) => ({ ...current, [variable.name]: 'Enter valid JSON.' }));
    }
  };

  const handleBooleanChange = useCallback(
    (variable, checked) => handleValueChange(variable, checked === true),
    [handleValueChange]
  );

  const handleStringChange = useCallback(
    (variable, nextValue) => {
      setDraftValues((current) => ({ ...current, [variable.name]: nextValue }));
      handleValueChange(variable, nextValue);
    },
    [handleValueChange]
  );

  const handleSubmit = async () => {
    if (typeof onSubmitVariables !== 'function' || hasBlockingErrors(errors)) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitVariables(
        prepareFlowVariablesForBackend(latestVariablesRef.current, { syncDefaultValue: true })
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (sortedVariables.length === 0) {
    return null;
  }

  return (
    <section className={cn('border-t border-border bg-background', className)}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 border-b border-border px-4 py-3 text-left transition-colors hover:bg-muted/30"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <div className="flex min-w-0 items-center gap-2">
          <ChevronDown
            size={16}
            className={cn(
              'shrink-0 text-muted-foreground transition-transform',
              !open && '-rotate-90'
            )}
          />
          <div>
            <h2 className="text-sm font-semibold text-foreground">Flow variables</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Submitted values are saved into the flow JSON.
            </p>
          </div>
        </div>
        <Badge variant="outline" className="shrink-0">
          {sortedVariables.length}
        </Badge>
      </button>

      {open && (
        <div className="divide-y divide-border">
          {sortedVariables.map((variable) => {
            const draftValue = draftValues[variable.name] ?? '';
            const error = errors[variable.name] || '';

            return (
              <FlowVariableRow
                key={variable.name}
                draftValue={draftValue}
                error={error}
                handleCronChange={handleCronChange}
                handleCronTimezoneChange={handleCronTimezoneChange}
                handleJsonBlur={handleJsonBlur}
                handleJsonChange={handleJsonChange}
                handleNumberChange={handleNumberChange}
                handlePeopleChange={handlePeopleChange}
                handleBooleanChange={handleBooleanChange}
                handleStringChange={handleStringChange}
                safeVariables={safeVariables}
                variable={variable}
              />
            );
          })}
        </div>
      )}

      {open && (
        <div className="sticky bottom-0 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
          <Button
            type="button"
            size="sm"
            className="w-full gap-2"
            disabled={
              isSubmitting || hasBlockingErrors(errors) || typeof onSubmitVariables !== 'function'
            }
            onClick={handleSubmit}
          >
            <Save size={14} />
            {getSubmitButtonLabel(isSubmitting)}
          </Button>
        </div>
      )}
    </section>
  );
}

FlowVariablesPanel.propTypes = {
  variables: PropTypes.arrayOf(PropTypes.object),
  onVariablesChange: PropTypes.func.isRequired,
  onSubmitVariables: PropTypes.func,
  className: PropTypes.string,
  defaultOpen: PropTypes.bool,
};

FlowVariablesPanel.defaultProps = {
  variables: [],
  onSubmitVariables: null,
  className: '',
  defaultOpen: true,
};
