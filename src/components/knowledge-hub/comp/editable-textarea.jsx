import Text from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useCallback, useEffect, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { useClickOutsideEditing } from '../hooks/use-click-outside-editing';

export default function EditableTextarea({
  id,
  name = 'description',
  error: externalError,
  className,
  ...props
}) {
  const [isEditing, setIsEditing] = useState(false);

  const { register, formState } = useFormContext();

  // Register this field inside the component
  const {
    ref: registerRef,
    onBlur: registerOnBlur,
    onChange: registerOnChange,
    onKeyDown: registerOnKeyDown,
    ...registerProps
  } = register(name, {
    required: 'Description is required',
    minLength: {
      value: 10,
      message: 'Description must be at least 10 characters',
    },
  });

  const error = externalError || formState.errors?.[name];

  useClickOutsideEditing(id, isEditing, setIsEditing);

  // stable keydown handler
  const handleKeyDown = useCallback(
    (e) => {
      // When user presses Tab (including Shift+Tab), treat as click-outside: stop editing and let browser move focus.
      if (e.key === 'Tab' && isEditing) {
        setIsEditing(false);
        // do not prevent default so focus moves naturally
      }

      // call register's onKeyDown if provided (preserves RHF behavior)
      if (typeof registerOnKeyDown === 'function') {
        registerOnKeyDown(e);
      }

      // call any onKeyDown passed via props
      if (typeof props.onKeyDown === 'function') {
        props.onKeyDown(e);
      }
    },
    [isEditing, registerOnKeyDown, props]
  );

  return (
    <>
      <Textarea
        id={id}
        {...registerProps}
        {...props}
        ref={registerRef}
        readOnly={!isEditing}
        onClick={() => setIsEditing(true)}
        autoFocus={isEditing}
        onKeyDown={handleKeyDown}
        onBlur={(e) => {
          // ensure RHF's onBlur still runs
          if (typeof registerOnBlur === 'function') registerOnBlur(e);
          // intentionally do not setIsEditing(false) here to avoid visual artifacts;
          // click-outside handler and Tab handling will close editing.
        }}
        onChange={(e) => {
          if (typeof registerOnChange === 'function') registerOnChange(e);
          if (typeof props.onChange === 'function') props.onChange(e);
        }}
        className={cn(
          'w-full rounded-md focus:outline-none disabled:cursor-pointer min-h-fit disabled:opacity-100',
          isEditing
            ? 'cursor-text mb-2'
            : 'cursor-pointer border-none ring-0 p-0 focus:ring-0 focus:outline-none resize-none opacity-50',
          className
        )}
        aria-invalid={!!error}
        aria-label={name}
      />

      {error && <Text className="text-destructive">{error.message}</Text>}
    </>
  );
}
