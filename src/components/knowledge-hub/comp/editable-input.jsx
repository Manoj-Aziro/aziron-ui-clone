import { Input } from '@/components/ui/input';
import Text from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { useClickOutsideEditing } from '../hooks/use-click-outside-editing';
import { handleKeyDown } from '../utils/edit-modal';

export default function EditableInput({
  id,
  name = 'name',
  className,
  error: externalError,
  ...props
}) {
  const [isEditing, setIsEditing] = useState(false);

  const { register, formState } = useFormContext();

  // register the field inside this component
  const {
    ref: registerRef,
    onBlur: registerOnBlur,
    onChange: registerOnChange,
    onKeyDown: registerOnKeyDown,
    ...registerProps
  } = register(name, {
    required: 'Knowledge Hub name is required',
    minLength: {
      value: 3,
      message: 'Name must be at least 3 characters',
    },
  });

  const error = externalError || formState.errors?.[name];

  useClickOutsideEditing(id, isEditing, setIsEditing);

  return (
    <>
      <Input
        id={id}
        {...registerProps}
        {...props}
        ref={registerRef}
        readOnly={!isEditing}
        onClick={() => setIsEditing(true)}
        onKeyDown={(e) =>
          handleKeyDown(e, isEditing, setIsEditing, registerOnKeyDown, props.onKeyDown)
        }
        onBlur={(e) => {
          // ensure RHF's onBlur still runs
          if (typeof registerOnBlur === 'function') registerOnBlur(e);
          // we don't immediately setIsEditing(false) here because click-outside handles it,
          // however if needed you can enable onBlur to close editing (it can cause visual artifacts in some UIs)
        }}
        onChange={(e) => {
          if (typeof registerOnChange === 'function') registerOnChange(e);
          if (typeof props.onChange === 'function') props.onChange(e);
        }}
        autoFocus={isEditing}
        className={cn(
          'disabled:cursor-pointer disabled:opacity-100 text-left',
          isEditing
            ? 'cursor-text mb-2 '
            : 'cursor-pointer border-none ring-0 p-0 focus:ring-0 focus:outline-none',
          className
        )}
        aria-invalid={!!error}
        aria-label={name}
      />

      {error && <Text className="text-destructive">{error.message}</Text>}
    </>
  );
}
