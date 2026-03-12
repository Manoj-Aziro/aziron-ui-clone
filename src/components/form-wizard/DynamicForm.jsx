import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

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
  if (isRequired) {
    registrationObj = form?.register(label, {
      required: `${formatLabel(label)} is required`,
    });
  } else {
    registrationObj = form?.register(label);
  }

  if (!xPreconfigured) {
    return null;
  }

  return (
    <section className={cn('flex flex-col gap-2', !xPreconfigured && 'hidden')}>
      <Label>
        <span>{formatLabel(label)}</span>

        {isRequired && <span className="ml-1 text-destructive">*</span>}
      </Label>

      <Slot
        name={label}
        type={type === 'integer' ? 'number' : type === 'boolean' ? 'checkbox' : 'text'}
        enumArr={enumArr}
        defaultValue={defaultValue}
        {...registrationObj}
        formState={form?.formState}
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

/*
  Note on `_defaultValue`:
  We destructure and rename `defaultValue` to `_defaultValue` to intentionally ignore it here.
*/
function SelComp({ enumArr, formState, defaultValue: _defaultValue, ...props }) {
  return (
    <>
      <style>{SELCOMP_STYLES}</style>
      <select
        {...props}
        className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm shadow-sm"
      >
        {enumArr?.map((e) => (
          <option key={e}>{e}</option>
        ))}
      </select>

      {formState?.errors && formState?.errors[props.name] && (
        <p className="text-xs text-destructive mt-1">{formState.errors[props.name].message}</p>
      )}
    </>
  );
}

// _enumArr This avoids passing unsupported enum data to the Input component.
function InputComp({ enumArr: _enumArr, formState, ...props }) {
  return (
    <>
      <Input {...props} />

      {formState?.errors && formState?.errors[props.name] && (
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

      {formState?.errors && formState?.errors[props.name] && (
        <p className="text-xs text-destructive mt-1">{formState.errors[props.name].message}</p>
      )}
    </>
  );
}

const SELCOMP_STYLES = `
        select,
        ::picker(select) {
          appearance: base-select;
        }

        select::picker-icon {
          color: #999999;
          transition: 0.3s rotate;
        }

        select:open::picker-icon {
          rotate: 180deg;
        }

        select {
          display: flex;
          justify-content: center;
          align-items: center;
        }

        option {
          padding: 8px;
        }

        option:first-of-type {
          border-radius: 8px 8px 0 0;
        }

        option:last-of-type {
          border-radius: 0 0 8px 8px;
        }

        ::picker(select) {
          border-radius: 8px;
        }

        option:not(option:last-of-type) {
          border-bottom: none;
        }

        option:checked {
          font-weight: bold;
        }

        option::checkmark {
          order: 1;
          margin-left: auto;
        }

        ::picker(select) {
          opacity: 0;
          transition: all 0.1s allow-discrete;
        }

        ::picker(select):popover-open {
          opacity: 1;
        }

        @starting-style {
          ::picker(select):popover-open {
            opacity: 0;
          }
        }
        ::picker(select) {
          top: calc(anchor(bottom) + 5px);
          left: anchor(0%);
        }

        `;
