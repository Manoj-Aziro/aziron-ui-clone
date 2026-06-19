import { arr, propsOf, str } from './helpers';
import { ProgressRenderer } from './metrics';

export function FormRenderer({ children }) {
  return <form className="space-y-2">{children}</form>;
}

export function FieldsetRenderer({ element, children }) {
  const props = propsOf(element);
  return (
    <fieldset className="space-y-2 rounded-md border border-border p-2">
      {props.legend ? (
        <legend className="px-1 text-xs font-medium">{str(props.legend)}</legend>
      ) : null}
      {children}
    </fieldset>
  );
}

export function InputRenderer({ element }) {
  const props = propsOf(element);
  return (
    <input
      value={str(props.value)}
      placeholder={str(props.placeholder)}
      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
    />
  );
}

export function TextareaRenderer({ element }) {
  const props = propsOf(element);
  return (
    <textarea
      value={str(props.value)}
      placeholder={str(props.placeholder)}
      className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
    />
  );
}

export function SelectRenderer({ element }) {
  const props = propsOf(element);
  return (
    <select
      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      value={str(props.value)}
      required={!!props.required}
    >
      {props.placeholder && (
        <option value="" disabled hidden>
          {str(props.placeholder)}
        </option>
      )}
      {arr(props.options).map((opt, index) => (
        <option key={opt?.value ?? `opt-${index}`} value={opt?.value}>
          {str(opt?.label)}
        </option>
      ))}
    </select>
  );
}

export function MultiSelectRenderer({ element }) {
  const props = propsOf(element);
  return (
    <select
      multiple
      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      value={arr(props.value).map(str)}
    >
      {arr(props.options).map((opt, index) => (
        <option key={opt?.value ?? `opt-${index}`} value={opt?.value}>
          {str(opt?.label)}
        </option>
      ))}
    </select>
  );
}

export function CheckboxRenderer({ element }) {
  const props = propsOf(element);
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" defaultChecked={!!props.checked || !!props.defaultChecked} />
      {str(props.label)}
    </label>
  );
}

export function RadioRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="flex flex-col gap-1">
      {arr(props.options).map((opt, index) => (
        <label key={opt?.value ?? `opt-${index}`} className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={props.name}
            value={opt?.value}
            defaultChecked={props.value === opt?.value || props.defaultValue === opt?.value}
          />
          {str(opt?.label)}
        </label>
      ))}
    </div>
  );
}

export function SwitchRenderer({ element }) {
  const props = propsOf(element);
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" role="switch" defaultChecked={!!props.checked || !!props.defaultChecked} />
      {str(props.label)}
    </label>
  );
}

export const SliderRenderer = ProgressRenderer;

export function DatePickerRenderer({ element }) {
  const props = propsOf(element);
  return (
    <input
      type="date"
      value={str(props.value)}
      placeholder={str(props.placeholder)}
      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      required={!!props.required}
    />
  );
}

export function TimePickerRenderer({ element }) {
  const props = propsOf(element);
  return (
    <input
      type="time"
      value={str(props.value)}
      placeholder={str(props.placeholder)}
      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      required={!!props.required}
    />
  );
}

export function ButtonRenderer({ element }) {
  const props = propsOf(element);
  return (
    <button
      type="button"
      className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
    >
      {str(props.label || props.text)}
    </button>
  );
}

export function ButtonGroupRenderer({ element }) {
  const props = propsOf(element);
  const items = arr(props.items || props.buttons);
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item, index) => (
        <button
          key={`btn-${index}`}
          type="button"
          className="rounded-md border border-border px-3 py-1.5 text-sm"
        >
          {str(item?.label || item?.text)}
        </button>
      ))}
    </div>
  );
}
