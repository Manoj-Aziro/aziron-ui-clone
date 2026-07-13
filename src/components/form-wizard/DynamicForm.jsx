import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function DynamicForm({ label, valObj, required, form }) {
  const {
    type,
    description,
    enum: enumArr,
    default: defaultValue,
    'x-preconfigured': xPreconfigured,
  } = valObj;

  let Slot = fieldObj[type] || fieldObj.string;

  if (enumArr?.length > 0) {
    Slot = fieldObj?.enum;
  }

  const isRequired = required?.includes(label);

  let registrationObj = {};
  let rules = {};
  if (isRequired) {
    rules = {
      required: `${formatLabel(label)} is required`,
    };
  }

  if (enumArr?.length === 0 || !enumArr) {
    if (isRequired) {
      registrationObj = form?.register(label, rules);
    } else {
      registrationObj = form?.register(label);
    }
  }

  if (!xPreconfigured) {
    return null;
  }

  let slotType = 'text';
  if (type === 'integer') {
    slotType = 'number';
  } else if (type === 'boolean') {
    slotType = 'checkbox';
  }

  return (
    <section className={cn('flex flex-col gap-2')}>
      <Label>
        <span>{formatLabel(label)}</span>

        {isRequired && <span className="ml-1 text-destructive">*</span>}
      </Label>

      <Slot
        name={label}
        type={slotType}
        enumArr={enumArr}
        defaultValue={defaultValue}
        {...registrationObj}
        formState={form?.formState}
        control={form?.control}
        rules={rules}
      />

      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </section>
  );
}

DynamicForm.propTypes = {
  label: PropTypes.string.isRequired,
  valObj: PropTypes.shape({
    type: PropTypes.string,
    description: PropTypes.string,
    enum: PropTypes.array,
    default: PropTypes.any,
    'x-preconfigured': PropTypes.bool,
  }).isRequired,
  required: PropTypes.arrayOf(PropTypes.string),
  form: PropTypes.shape({
    register: PropTypes.func,
    formState: PropTypes.object,
    control: PropTypes.object,
  }),
};

DynamicForm.defaultProps = {
  required: [],
  form: null,
};

const fieldObj = {
  enum: SelComp,
  string: InputComp,
  boolean: SwitchComp,
};

function SelComp({ enumArr, formState, control, name, defaultValue }) {
  if (!control) {
    return null;
  }

  return (
    <>
      <Controller
        name={name}
        control={control}
        defaultValue={defaultValue ?? ''}
        render={({ field }) => (
          <Select onValueChange={field.onChange} value={field.value}>
            <SelectTrigger className="w-full data-[state=open]:ring-1 data-[state=open]:ring-primary">
              <SelectValue placeholder="Select an option" />
            </SelectTrigger>

            <SelectContent>
              {enumArr?.map((option) => (
                <SelectItem key={option} value={option} className="w-full">
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />

      {formState?.errors?.[name] && (
        <p className="text-xs text-destructive mt-1">{formState.errors[name].message}</p>
      )}
    </>
  );
}

// _enumArr This avoids passing unsupported enum data to the Input component.
function InputComp({ enumArr: _enumArr, formState, ...props }) {
  return (
    <>
      <Input {...props} />

      {formState?.errors?.[props.name] && (
        <p className="text-xs text-destructive mt-1">{formState.errors[props.name].message}</p>
      )}
    </>
  );
}

// _enumArr This avoids passing unsupported enum data to the Input component.
function SwitchComp({ enumArr: _enumArr, formState, defaultValue: _dv, ...props }) {
  return (
    <>
      <label className="relative inline-flex items-center cursor-pointer">
        <input
          aria-invalid={!!formState?.errors?.[props.name]}
          aria-describedby={formState?.errors?.[props.name] ? `${props.name}-error` : undefined}
          className="sr-only peer"
          {...props}
        />

        {/* Track */}
        <div className="w-11 h-6 rounded-full peer-checked:bg-primary bg-input  border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50"></div>

        {/* Thumb */}
        <div className="absolute left-1 top-1 w-4 h-4 bg-background pointer-events-none ring-0 rounded-full transition-transform peer-checked:translate-x-5"></div>
      </label>

      {formState?.errors?.[props.name] && (
        <p className="text-xs text-destructive mt-1">{formState.errors[props.name].message}</p>
      )}
    </>
  );
}

SelComp.propTypes = {
  enumArr: PropTypes.array,
  formState: PropTypes.object,
  control: PropTypes.object.isRequired,
  name: PropTypes.string.isRequired,
  defaultValue: PropTypes.any,
};

InputComp.propTypes = {
  enumArr: PropTypes.array,
  formState: PropTypes.object,
  name: PropTypes.string,
};

SwitchComp.propTypes = {
  enumArr: PropTypes.array,
  formState: PropTypes.object,
  defaultValue: PropTypes.any,
  name: PropTypes.string,
};
