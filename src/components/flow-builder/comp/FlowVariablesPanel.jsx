import { memo, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ChevronDown, Save } from 'lucide-react';

const EMPTY_VARIABLES = [];

const normalizeType = (type) => {
  const normalized = String(type || '')
    .trim()
    .toLowerCase();
  if (normalized === 'bool') return 'boolean';
  if (['string', 'number', 'boolean', 'object', 'array', 'cron'].includes(normalized)) {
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
      throw new Error('Expected JSON array.');
    }
    return parsed;
  }

  if (trimmed.startsWith('{')) {
    JSON.parse(trimmed);
    throw new Error('Expected JSON array.');
  }

  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const getVariableValue = (variable) =>
  variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';

const sortVariables = (variables) =>
  variables
    .map((variable, index) => ({ variable, index }))
    .sort((a, b) => {
      const aLocked = isMutable(a.variable) ? 0 : 1;
      const bLocked = isMutable(b.variable) ? 0 : 1;
      if (aLocked !== bLocked) return aLocked - bLocked;
      return a.index - b.index;
    })
    .map(({ variable }) => variable);

const updateVariableValue = (variables, variableName, nextValue) =>
  variables.map((variable) => {
    if (variable?.name === variableName) {
      return { ...variable, value: nextValue };
    }
    return variable;
  });

const hasBlockingErrors = (errors) => Object.values(errors).some(Boolean);

export function FlowVariablesPanel({
  variables,
  onVariablesChange,
  onSubmitVariables,
  className,
  defaultOpen = true,
}) {
  const safeVariables = Array.isArray(variables) ? variables : EMPTY_VARIABLES;
  const sortedVariables = useMemo(() => sortVariables(safeVariables), [safeVariables]);
  const latestVariablesRef = useRef(safeVariables);
  const [draftValues, setDraftValues] = useState({});
  const [errors, setErrors] = useState({});
  const [open, setOpen] = useState(defaultOpen);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    latestVariablesRef.current = safeVariables;
    const nextDrafts = {};
    safeVariables.forEach((variable) => {
      const type = normalizeType(variable?.type);
      const value = getVariableValue(variable);
      nextDrafts[variable.name] =
        type === 'object' || type === 'array' ? stringifyJsonValue(value, type) : String(value);
    });
    setDraftValues(nextDrafts);
    setErrors({});
  }, [safeVariables]);

  const handleValueChange = (variable, nextValue) => {
    const nextVariables = updateVariableValue(
      latestVariablesRef.current.length ? latestVariablesRef.current : safeVariables,
      variable.name,
      nextValue
    );
    latestVariablesRef.current = nextVariables;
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
      const parsed =
        type === 'array' ? parseArrayDraftValue(rawValue) : JSON.parse(rawValue);

      if (
        type === 'object' &&
        (Array.isArray(parsed) || parsed === null || typeof parsed !== 'object')
      ) {
        throw new Error('Expected JSON object.');
      }
      setErrors((current) => ({ ...current, [variable.name]: '' }));
      handleValueChange(variable, parsed);
    } catch (error) {
      const message =
        error instanceof SyntaxError ? 'Enter valid JSON.' : error?.message || 'Enter valid JSON.';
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
      const parsed =
        type === 'array'
          ? parseArrayDraftValue(draftValues[variable.name])
          : JSON.parse(draftValues[variable.name]);
      setDraftValues((current) => ({
        ...current,
        [variable.name]: JSON.stringify(parsed, null, 2),
      }));
    } catch {
      setErrors((current) => ({ ...current, [variable.name]: 'Enter valid JSON.' }));
    }
  };

  const handleSubmit = async () => {
    if (typeof onSubmitVariables !== 'function' || hasBlockingErrors(errors)) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitVariables(latestVariablesRef.current);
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
            const type = normalizeType(variable?.type);
            const mutable = isMutable(variable);
            const value = getVariableValue(variable);
            const draftValue = draftValues[variable.name] ?? '';
            const error = errors[variable.name] || '';
            const description = String(variable?.description || '').trim();
            const inputId = `flow-variable-${variable.name}`;
            const booleanValue = Boolean(value);
            const isLongString =
              type === 'string' && (String(value).length > 72 || String(value).includes('\n'));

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

                {type === 'boolean' ? (
                  <div className="flex items-center gap-2">
                    <Switch
                      id={inputId}
                      checked={booleanValue}
                      disabled={!mutable}
                      aria-label={`${variable.name} value`}
                      onCheckedChange={(checked) => handleValueChange(variable, checked === true)}
                    />
                    <span className="text-xs text-muted-foreground">
                      {booleanValue ? 'true' : 'false'}
                    </span>
                  </div>
                ) : type === 'number' ? (
                  <Input
                    id={inputId}
                    type="number"
                    value={draftValue}
                    disabled={!mutable}
                    isError={error !== ''}
                    onChange={(event) => handleNumberChange(variable, event.target.value)}
                  />
                ) : type === 'object' || type === 'array' ? (
                  <Textarea
                    id={inputId}
                    value={draftValue}
                    disabled={!mutable}
                    isError={error !== ''}
                    className="min-h-28 font-mono text-xs"
                    onChange={(event) => handleJsonChange(variable, event.target.value, type)}
                    onBlur={() => handleJsonBlur(variable)}
                  />
                ) : isLongString ? (
                  <Textarea
                    id={inputId}
                    value={draftValue}
                    disabled={!mutable}
                    className="min-h-24 text-xs"
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setDraftValues((current) => ({ ...current, [variable.name]: nextValue }));
                      handleValueChange(variable, nextValue);
                    }}
                  />
                ) : (
                  <Input
                    id={inputId}
                    value={draftValue}
                    disabled={!mutable}
                    className={type === 'cron' ? 'font-mono text-xs' : undefined}
                    placeholder={type === 'cron' ? '0 10 * * 1-5' : undefined}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setDraftValues((current) => ({ ...current, [variable.name]: nextValue }));
                      handleValueChange(variable, nextValue);
                    }}
                  />
                )}

                {error && <p className="text-xs text-destructive">{error}</p>}
              </div>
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
            {isSubmitting ? 'Saving...' : 'Submit values'}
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

export const MemoFlowVariablesPanel = memo(FlowVariablesPanel);
