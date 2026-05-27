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
      readOnly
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
      readOnly
      value={str(props.value)}
      placeholder={str(props.placeholder)}
      className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
    />
  );
}

export function SelectRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="rounded-md border border-input bg-background px-3 py-2 text-sm">
      {str(props.value || props.placeholder)}
    </div>
  );
}

export const MultiSelectRenderer = SelectRenderer;
export const CheckboxRenderer = SelectRenderer;
export const RadioRenderer = SelectRenderer;
export const SwitchRenderer = SelectRenderer;
export const SliderRenderer = ProgressRenderer;
export const DatePickerRenderer = SelectRenderer;
export const TimePickerRenderer = SelectRenderer;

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
