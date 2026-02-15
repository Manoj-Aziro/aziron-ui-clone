import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

export function DynamicForm({ label, valObj, required }) {
  const { type, description, enum: enumArr, default: defaultValue } = valObj;

  let Slot = testObj[type] || testObj.string;

  if (enumArr?.length > 0) {
    Slot = testObj?.enum;
  }

  const isRequired = required?.includes(label);

  return (
    <section className="flex flex-col gap-2">
      <Label>
        <span>{formatLabel(label)}</span>

        {isRequired && <span className="ml-1 text-destructive">*</span>}
      </Label>

      <Slot
        name={label}
        type={type === 'integer' ? 'number' : type}
        enumArr={enumArr}
        defaultValue={defaultValue}
        required={isRequired}
      />

      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </section>
  );
}

const testObj = {
  enum: SelComp,
  string: InputComp,
  boolean: SwitchComp,
};

function SelComp({ enumArr, ...props }) {
  return (
    <>
      <style>{`
        .scoped {
          --background: black;
          --color: white;
        }

        .scoped.dark {
          --background: white;
          --color: black;
        }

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

        .scoped option {
          padding: 8px;
          background-color: var(--background);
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

        option:hover,
        option:focus {
          background-color: var(--background);
          color: var(--color);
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
          transition: all 0.3s allow-discrete;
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

        `}</style>
      <select
        {...props}
        className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm shadow-sm"
      >
        {enumArr?.map((e) => (
          <option key={e} className="scoped">
            {e}
          </option>
        ))}
      </select>
    </>
  );
}

// This avoids passing unsupported enum data to the Input component.
function InputComp({ enumArr: _enumArr, ...props }) {
  return <Input {...props} />;
}

function SwitchComp({ name, defaultValue, required }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input
        name={name}
        type="checkbox"
        className="sr-only peer"
        defaultChecked={defaultValue || false}
        required={required}
      />

      {/* Track */}
      <div className="w-11 h-6 rounded-full peer-checked:bg-primary bg-input  border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50"></div>

      {/* Thumb */}
      <div className="absolute left-1 top-1 w-4 h-4 bg-background pointer-events-none ring-0 rounded-full transition-transform peer-checked:translate-x-5"></div>
    </label>
  );
}
