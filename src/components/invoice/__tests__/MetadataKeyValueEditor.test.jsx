import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MetadataKeyValueEditor from '../MetadataKeyValueEditor';

describe('MetadataKeyValueEditor', () => {
  it('renders empty state when value is an empty object', () => {
    render(<MetadataKeyValueEditor value="{}" onChange={vi.fn()} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add field/i })).toBeInTheDocument();
  });

  it('renders rows for a flat object including a complex value row', () => {
    const value = JSON.stringify({ name: 'Acme', active: true, meta: { nested: 1 }, list: [1, 2] });
    render(<MetadataKeyValueEditor value={value} onChange={vi.fn()} />);
    // key inputs rendered
    expect(screen.getByDisplayValue('name')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Acme')).toBeInTheDocument();
    // complex label toggle present (object/array)
    expect(screen.getByText(/object/i)).toBeInTheDocument();
  });

  it('falls back to empty rows when given invalid JSON', () => {
    render(<MetadataKeyValueEditor value="not-json" onChange={vi.fn()} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
  });

  it('adds a new field and emits updated JSON', () => {
    const onChange = vi.fn();
    render(<MetadataKeyValueEditor value="{}" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Add field/i }));
    expect(onChange).toHaveBeenCalled();
  });

  it('updates a key value and removes a row, emitting JSON each time', () => {
    const onChange = vi.fn();
    render(<MetadataKeyValueEditor value={JSON.stringify({ a: '1' })} onChange={onChange} />);
    const valueInput = screen.getByDisplayValue('1');
    fireEvent.change(valueInput, { target: { value: '42' } });
    expect(onChange).toHaveBeenCalled();

    const removeBtn = screen.getByTitle('Remove field');
    fireEvent.click(removeBtn);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('expands a complex value to show the raw JSON textarea', () => {
    const { container } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ meta: { nested: 1 } })} onChange={vi.fn()} />
    );
    const toggle = screen.getByRole('button', { name: /object/i });
    fireEvent.click(toggle);
    expect(container.querySelector('textarea')).toBeInTheDocument();
  });

  it('re-syncs rows when parent feeds an external value change', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ a: '1' })} onChange={onChange} />
    );
    rerender(<MetadataKeyValueEditor value={JSON.stringify({ b: '2' })} onChange={onChange} />);
    expect(screen.getByDisplayValue('b')).toBeInTheDocument();
  });

  it('updates a key name and emits JSON', () => {
    const onChange = vi.fn();
    render(<MetadataKeyValueEditor value={JSON.stringify({ a: '1' })} onChange={onChange} />);
    const keyInput = screen.getByDisplayValue('a');
    fireEvent.change(keyInput, { target: { value: 'renamed' } });
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByDisplayValue('renamed')).toBeInTheDocument();
  });

  it('renders an array complex label and converts values to typed JSON', () => {
    const onChange = vi.fn();
    // booleans, numbers, strings, and an array complex value all in one object
    const value = JSON.stringify({ flag: true, off: false, count: 7, name: 'x', list: [1, 2, 3] });
    render(<MetadataKeyValueEditor value={value} onChange={onChange} />);
    expect(screen.getByText(/array · 3 items/i)).toBeInTheDocument();
    // emit JSON by adding a field; covers the typed-conversion branches in rowsToJsonStr
    fireEvent.click(screen.getByRole('button', { name: /Add field/i }));
    const emitted = onChange.mock.calls.at(-1)[0];
    const parsed = JSON.parse(emitted);
    expect(parsed.flag).toBe(true);
    expect(parsed.off).toBe(false);
    expect(parsed.count).toBe(7);
    expect(parsed.name).toBe('x');
    expect(parsed.list).toEqual([1, 2, 3]);
  });

  it('renders single-item array label correctly', () => {
    render(<MetadataKeyValueEditor value={JSON.stringify({ one: [1] })} onChange={vi.fn()} />);
    expect(screen.getByText(/array · 1 item$/i)).toBeInTheDocument();
  });

  it('edits the raw JSON of an expanded complex value', () => {
    const onChange = vi.fn();
    const { container } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ meta: { nested: 1 } })} onChange={onChange} />
    );
    fireEvent.click(screen.getByRole('button', { name: /object/i }));
    const textarea = container.querySelector('textarea');
    expect(textarea).toBeInTheDocument();
    fireEvent.change(textarea, { target: { value: '{"nested":2}' } });
    expect(onChange).toHaveBeenCalled();
    // collapse again
    fireEvent.click(screen.getByRole('button', { name: /object/i }));
    expect(container.querySelector('textarea')).not.toBeInTheDocument();
  });

  it('keeps invalid complex JSON as a raw string when serializing', () => {
    const onChange = vi.fn();
    const { container } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ meta: { nested: 1 } })} onChange={onChange} />
    );
    fireEvent.click(screen.getByRole('button', { name: /object/i }));
    const textarea = container.querySelector('textarea');
    fireEvent.change(textarea, { target: { value: 'not valid json {' } });
    // emit again via add field; serializer should fall back to keeping the raw string
    fireEvent.click(screen.getByRole('button', { name: /Add field/i }));
    expect(onChange).toHaveBeenCalled();
  });

  it('treats array root value as empty rows', () => {
    render(<MetadataKeyValueEditor value={JSON.stringify([1, 2, 3])} onChange={vi.fn()} />);
    expect(screen.getByText(/No fields yet/i)).toBeInTheDocument();
  });

  it('does not re-sync rows when the value matches our last emitted output', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MetadataKeyValueEditor value={JSON.stringify({ a: '1' })} onChange={onChange} />
    );
    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '5' } });
    const lastEmitted = onChange.mock.calls.at(-1)[0];
    // Feed our own output back in; rows should NOT be re-parsed (no reset)
    rerender(<MetadataKeyValueEditor value={lastEmitted} onChange={onChange} />);
    expect(screen.getByDisplayValue('5')).toBeInTheDocument();
  });
});
