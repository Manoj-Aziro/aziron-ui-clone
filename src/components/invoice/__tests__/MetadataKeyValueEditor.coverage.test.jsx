import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { useState } from 'react';
import MetadataKeyValueEditor from '../MetadataKeyValueEditor';

// Stub lucide icons to lightweight elements (keeps test focused & fast).
vi.mock('lucide-react', () => ({
  Plus: (props) => <span data-testid="icon-plus" {...props} />,
  Trash2: (props) => <span data-testid="icon-trash" {...props} />,
  ChevronDown: (props) => <span data-testid="icon-chevron-down" {...props} />,
  ChevronRight: (props) => <span data-testid="icon-chevron-right" {...props} />,
}));

// Controlled wrapper that feeds the editor's own output back to it, mimicking
// the real parent usage (so the lastEmitted-ref re-sync logic is exercised).
function ControlledHarness({ initial = '{}', onChange }) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <MetadataKeyValueEditor
        value={value}
        onChange={(next) => {
          onChange?.(next);
          setValue(next);
        }}
      />
      {/* Expose an external-setter so tests can simulate an outside edit */}
      <button data-testid="external-set" onClick={() => setValue('{"ext":"outside"}')}>
        ext
      </button>
      <button
        data-testid="external-set-same"
        onClick={() => setValue((v) => v)}
      >
        ext-same
      </button>
    </div>
  );
}

function keyInputs() {
  return screen.getAllByPlaceholderText('field_name');
}
function valueInputs() {
  return screen.getAllByPlaceholderText('value');
}

describe('MetadataKeyValueEditor', () => {
  let onChange;
  beforeEach(() => {
    onChange = vi.fn();
  });

  it('renders empty state when value is an empty object', () => {
    render(<MetadataKeyValueEditor value="{}" onChange={onChange} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add field/i })).toBeInTheDocument();
    // Header labels present
    expect(screen.getByText('Key')).toBeInTheDocument();
    expect(screen.getByText('Value')).toBeInTheDocument();
  });

  it('renders empty state for undefined value (parseToRows default branch)', () => {
    render(<MetadataKeyValueEditor value={undefined} onChange={onChange} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
  });

  it('renders empty for array input (Array.isArray branch -> [])', () => {
    render(<MetadataKeyValueEditor value="[1,2,3]" onChange={onChange} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
  });

  it('renders empty for a primitive/non-object JSON value', () => {
    render(<MetadataKeyValueEditor value="42" onChange={onChange} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
  });

  it('renders empty for invalid JSON (parse catch branch)', () => {
    render(<MetadataKeyValueEditor value="{not valid" onChange={onChange} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
  });

  it('renders a row for each simple key/value pair and handles null value', () => {
    render(
      <MetadataKeyValueEditor
        value={JSON.stringify({ name: 'acme', count: 3, nil: null })}
        onChange={onChange}
      />
    );
    expect(keyInputs()).toHaveLength(3);
    const keyVals = keyInputs().map((i) => i.value).sort();
    expect(keyVals).toEqual(['count', 'name', 'nil']);
    // null -> empty string displayValue
    const inputs = valueInputs();
    const displayed = inputs.map((i) => i.value).sort();
    expect(displayed).toContain('acme');
    expect(displayed).toContain('3');
    expect(displayed).toContain('');
  });

  it('updateKey emits new JSON and editing key value renames the field', () => {
    render(
      <ControlledHarness initial={JSON.stringify({ a: 'x' })} onChange={onChange} />
    );
    const keyInput = keyInputs()[0];
    fireEvent.change(keyInput, { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalled();
    const last = JSON.parse(onChange.mock.calls.at(-1)[0]);
    expect(last).toEqual({ b: 'x' });
  });

  it('updateDisplayValue coerces booleans, numbers and strings', () => {
    // boolean true
    const { unmount } = render(
      <ControlledHarness initial={JSON.stringify({ a: '' })} onChange={onChange} />
    );
    fireEvent.change(valueInputs()[0], { target: { value: 'true' } });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({ a: true });
    unmount();

    onChange.mockClear();
    const { unmount: u2 } = render(
      <ControlledHarness initial={JSON.stringify({ a: '' })} onChange={onChange} />
    );
    fireEvent.change(valueInputs()[0], { target: { value: 'false' } });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({ a: false });
    u2();

    onChange.mockClear();
    const { unmount: u3 } = render(
      <ControlledHarness initial={JSON.stringify({ a: '' })} onChange={onChange} />
    );
    fireEvent.change(valueInputs()[0], { target: { value: '12.5' } });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({ a: 12.5 });
    u3();

    onChange.mockClear();
    const { unmount: u4 } = render(
      <ControlledHarness initial={JSON.stringify({ a: '' })} onChange={onChange} />
    );
    fireEvent.change(valueInputs()[0], { target: { value: 'hello' } });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({ a: 'hello' });
    u4();
  });

  it('rowsToJsonStr skips rows whose key is blank/whitespace', () => {
    render(<ControlledHarness initial="{}" onChange={onChange} />);
    // Add a field but leave key blank -> should serialize to {}
    fireEvent.click(screen.getByRole('button', { name: /Add field/i }));
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({});

    // Now type a key with only whitespace then a value: still skipped.
    fireEvent.change(keyInputs()[0], { target: { value: '   ' } });
    fireEvent.change(valueInputs()[0], { target: { value: 'v' } });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({});
  });

  it('addRow appends an empty editable row and removeRow deletes it', () => {
    render(<ControlledHarness initial={JSON.stringify({ a: '1' })} onChange={onChange} />);
    expect(keyInputs()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Add field/i }));
    expect(keyInputs()).toHaveLength(2);

    // Give the new row a key+value and confirm output contains both.
    fireEvent.change(keyInputs()[1], { target: { value: 'b' } });
    fireEvent.change(valueInputs()[1], { target: { value: '2' } });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({ a: 1, b: 2 });

    // Remove first row.
    const trashButtons = screen.getAllByTitle('Remove field');
    fireEvent.click(trashButtons[0]);
    expect(keyInputs()).toHaveLength(1);
    expect(JSON.parse(onChange.mock.calls.at(-1)[0])).toEqual({ b: 2 });
  });

  it('renders a complex (object) row with collapsible label and toggles the textarea', () => {
    render(
      <MetadataKeyValueEditor
        value={JSON.stringify({ obj: { nested: true } })}
        onChange={onChange}
      />
    );
    // Complex rows show a label button, not a value input.
    expect(screen.queryByPlaceholderText('value')).toBeNull();
    expect(screen.getByText('object')).toBeInTheDocument();
    // Collapsed by default -> chevron-right, no textarea.
    expect(screen.getByTestId('icon-chevron-right')).toBeInTheDocument();
    expect(document.querySelector('textarea')).toBeNull();

    // Expand.
    fireEvent.click(screen.getByText('object'));
    expect(screen.getByTestId('icon-chevron-down')).toBeInTheDocument();
    const textarea = document.querySelector('textarea');
    expect(textarea).not.toBeNull();
    expect(textarea.value).toContain('nested');

    // Collapse again.
    fireEvent.click(screen.getByText('object'));
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('complexLabel reflects array length (single, plural and empty)', () => {
    const { unmount } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ arr: [1] })} onChange={onChange} />
    );
    expect(screen.getByText('array · 1 item')).toBeInTheDocument();
    unmount();

    const { unmount: u2 } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ arr: [1, 2] })} onChange={onChange} />
    );
    expect(screen.getByText('array · 2 items')).toBeInTheDocument();
    u2();

    render(
      <MetadataKeyValueEditor value={JSON.stringify({ arr: [] })} onChange={onChange} />
    );
    expect(screen.getByText('array · 0 items')).toBeInTheDocument();
  });

  it('editing a complex textarea with invalid JSON keeps the raw string (rowsToJsonStr catch)', () => {
    render(
      <ControlledHarness
        initial={JSON.stringify({ obj: { a: 1 } })}
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByText('object'));
    const textarea = document.querySelector('textarea');
    // Type invalid JSON -> serialization falls back to storing the raw string.
    fireEvent.change(textarea, { target: { value: '{ broken' } });
    const out = JSON.parse(onChange.mock.calls.at(-1)[0]);
    expect(out.obj).toBe('{ broken');

    // Now valid JSON -> parsed back into an object.
    fireEvent.change(document.querySelector('textarea'), {
      target: { value: '{"x": 5}' },
    });
    expect(JSON.parse(onChange.mock.calls.at(-1)[0]).obj).toEqual({ x: 5 });
  });

  it('complexLabel shows "complex (invalid JSON)" for unparsable complex displayValue', () => {
    // Reach the complex branch: start with an object, expand, then type invalid JSON
    // back into the textarea so the label re-renders via complexLabel's catch.
    render(<ControlledHarness initial={JSON.stringify({ obj: { a: 1 } })} onChange={onChange} />);
    fireEvent.click(screen.getByText('object'));
    fireEvent.change(document.querySelector('textarea'), {
      target: { value: 'definitely not json' },
    });
    expect(screen.getByText('complex (invalid JSON)')).toBeInTheDocument();
  });

  it('complexLabel returns "complex" for a parsable primitive displayValue', () => {
    // A complex row stays complex (isComplex sticks), but if its textarea is
    // edited to a valid JSON *primitive* (e.g. a number), complexLabel parses it
    // successfully yet it is neither array nor object -> the "complex" branch.
    render(<ControlledHarness initial={JSON.stringify({ obj: { a: 1 } })} onChange={onChange} />);
    fireEvent.click(screen.getByText('object'));
    fireEvent.change(document.querySelector('textarea'), {
      target: { value: '5' },
    });
    expect(screen.getByText('complex')).toBeInTheDocument();
  });

  it('re-syncs rows when the parent changes value from an external source', () => {
    render(<ControlledHarness initial={JSON.stringify({ a: '1' })} onChange={onChange} />);
    expect(keyInputs()[0].value).toBe('a');

    // External edit replaces the value with something the component did not emit.
    fireEvent.click(screen.getByTestId('external-set'));
    expect(keyInputs()[0].value).toBe('ext');
    expect(valueInputs()[0].value).toBe('outside');
  });

  it('does not throw when parent re-renders with the identical value (no-op branch)', () => {
    render(<ControlledHarness initial={JSON.stringify({ a: '1' })} onChange={onChange} />);
    // Setting the same value should not change anything / not re-parse.
    fireEvent.click(screen.getByTestId('external-set-same'));
    expect(keyInputs()[0].value).toBe('a');
  });

  it('does not re-parse when the change originated internally (lastEmitted guard)', () => {
    // Edit a key internally; the controlled parent feeds the emitted JSON back.
    // Because lastEmitted === value, parseToRows must NOT run (which would mint
    // new random ids and discard focus). We assert the field count stays stable
    // and the typed value is preserved.
    render(<ControlledHarness initial={JSON.stringify({ a: '1' })} onChange={onChange} />);
    fireEvent.change(keyInputs()[0], { target: { value: 'renamed' } });
    expect(keyInputs()).toHaveLength(1);
    expect(keyInputs()[0].value).toBe('renamed');
  });

  it('renders intro/help text', () => {
    render(<MetadataKeyValueEditor value="{}" onChange={onChange} />);
    expect(
      screen.getByText(/Edit existing fields or add new key/i)
    ).toBeInTheDocument();
  });

  it('serializes a pre-existing complex object value back through rowsToJsonStr on edit', () => {
    // Touch the isComplex serialization path (valid JSON parse branch) by editing
    // the simple sibling key while a complex row exists.
    render(
      <ControlledHarness
        initial={JSON.stringify({ simple: 'x', obj: { a: 1 } })}
        onChange={onChange}
      />
    );
    const simpleInput = keyInputs().find((i) => i.value === 'simple');
    fireEvent.change(within(simpleInput.closest('div')).getByPlaceholderText('value'), {
      target: { value: 'y' },
    });
    const out = JSON.parse(onChange.mock.calls.at(-1)[0]);
    expect(out.simple).toBe('y');
    expect(out.obj).toEqual({ a: 1 });
  });
});
