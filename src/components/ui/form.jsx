import * as React from 'react';
import PropTypes from 'prop-types';
import { Slot } from '@radix-ui/react-slot';
import { Controller, FormProvider, useFormContext } from 'react-hook-form';

import { cn } from '@/lib/utils';

const Form = FormProvider;

const FormFieldContext = React.createContext({
  name: '',
});

const FormItemContext = React.createContext({
  id: '',
});

function useFormField() {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { getFieldState, formState } = useFormContext();
  const fieldState = fieldContext.name ? getFieldState(fieldContext.name, formState) : {};

  const id = itemContext.id;

  return {
    id,
    name: fieldContext.name,
    formItemId: id ? `${id}-form-item` : undefined,
    formDescriptionId: id ? `${id}-form-item-description` : undefined,
    formMessageId: id ? `${id}-form-item-message` : undefined,
    ...fieldState,
  };
}

const FormField = ({ control, name, render, rules, shouldUnregister }) => (
  <FormFieldContext.Provider value={{ name }}>
    <Controller
      name={name}
      control={control}
      render={render}
      rules={rules}
      shouldUnregister={shouldUnregister}
    />
  </FormFieldContext.Provider>
);

const FormItem = React.forwardRef(({ className, ...props }, ref) => {
  const id = React.useId();

  return (
    <FormItemContext.Provider value={{ id }}>
      <div ref={ref} className={cn('space-y-2', className)} {...props} />
    </FormItemContext.Provider>
  );
});
FormItem.displayName = 'FormItem';

const FormLabel = React.forwardRef(({ className, ...props }, ref) => {
  const { error, formItemId } = useFormField();
  return (
    <label
      ref={ref}
      className={cn(
        'text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        error ? 'text-destructive' : 'text-foreground',
        className
      )}
      htmlFor={formItemId}
      {...props}
    />
  );
});
FormLabel.displayName = 'FormLabel';

const FormControl = React.forwardRef(({ ...props }, ref) => {
  const { formItemId, formDescriptionId, formMessageId } = useFormField();
  return (
    <Slot
      ref={ref}
      id={formItemId}
      aria-describedby={formDescriptionId ?? formMessageId}
      aria-invalid={props['aria-invalid']}
      {...props}
    />
  );
});
FormControl.displayName = 'FormControl';

const FormDescription = React.forwardRef(({ className, ...props }, ref) => {
  const { formDescriptionId } = useFormField();
  return (
    <p
      ref={ref}
      id={formDescriptionId}
      className={cn('text-xs text-muted-foreground', className)}
      {...props}
    />
  );
});
FormDescription.displayName = 'FormDescription';

const FormMessage = React.forwardRef(({ className, children, ...props }, ref) => {
  const { error, formMessageId } = useFormField();
  const body = error ? error.message : children;

  if (!body) {
    return null;
  }

  return (
    <p
      ref={ref}
      id={formMessageId}
      className={cn('text-xs font-medium text-destructive', className)}
      {...props}
    >
      {body}
    </p>
  );
});
FormMessage.displayName = 'FormMessage';

export { Form, FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage };

FormField.propTypes = {
  control: PropTypes.object.isRequired,
  name: PropTypes.string.isRequired,
  render: PropTypes.func.isRequired,
  rules: PropTypes.object,
  shouldUnregister: PropTypes.bool,
};

FormItem.propTypes = {
  className: PropTypes.string,
  children: PropTypes.node,
};

FormLabel.propTypes = {
  className: PropTypes.string,
  children: PropTypes.node,
};

FormControl.propTypes = {
  children: PropTypes.node.isRequired,
  'aria-invalid': PropTypes.oneOfType([PropTypes.string, PropTypes.bool]),
};

FormDescription.propTypes = {
  className: PropTypes.string,
  children: PropTypes.node,
};

FormMessage.propTypes = {
  className: PropTypes.string,
  children: PropTypes.node,
};
