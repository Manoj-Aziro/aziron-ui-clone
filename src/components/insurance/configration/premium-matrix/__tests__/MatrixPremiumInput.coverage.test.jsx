import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createRef } from 'react';
import MatrixPremiumInput from '../MatrixPremiumInput';

function setup(props = {}) {
  const onChange = props.onChange ?? vi.fn();
  const utils = render(
    <MatrixPremiumInput
      ariaLabel="premium-input"
      onChange={onChange}
      {...props}
    />
  );
  const input = screen.getByLabelText('premium-input');
  return { input, onChange, ...utils };
}

describe('MatrixPremiumInput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders an empty input when value is empty string', () => {
    const { input } = setup({ value: '' });
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveAttribute('placeholder', '₹0');
  });

  it('renders an empty input when value is null', () => {
    const { input } = setup({ value: null });
    expect(input).toHaveValue('');
  });

  it('renders an empty input when value is undefined', () => {
    const { input } = setup({ value: undefined });
    expect(input).toHaveValue('');
  });

  it('formats a numeric value as INR currency when not focused', () => {
    const { input } = setup({ value: 12000 });
    // Indian currency formatting groups as 12,000
    expect(input.value).toContain('12,000');
    expect(input.value).toContain('₹');
  });

  it('forwards the ref to the underlying input element', () => {
    const ref = createRef();
    render(<MatrixPremiumInput value={5000} onChange={vi.fn()} ref={ref} ariaLabel="ref-input" />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it('respects the disabled prop', () => {
    const { input } = setup({ value: 100, disabled: true });
    expect(input).toBeDisabled();
  });

  it('on focus shows the raw string value (not formatted)', () => {
    const { input } = setup({ value: 12000 });
    fireEvent.focus(input);
    // While focused, text is String(value) = '12000', not the formatted currency
    expect(input).toHaveValue('12000');
    expect(input.value).not.toContain(',');
  });

  it('on focus shows empty text when value is empty', () => {
    const { input } = setup({ value: '' });
    fireEvent.focus(input);
    expect(input).toHaveValue('');
  });

  it('on focus shows empty text when value is null', () => {
    const { input } = setup({ value: null });
    fireEvent.focus(input);
    expect(input).toHaveValue('');
  });

  it('updates the displayed text on change while focused', () => {
    const { input } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '4500' } });
    expect(input).toHaveValue('4500');
  });

  it('on blur parses the typed text and calls onChange with the rounded number', () => {
    const { input, onChange } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '4500' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(4500);
  });

  it('on blur parses currency-formatted text (strips symbols/commas)', () => {
    const { input, onChange } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '₹1,250' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(1250);
  });

  it('on blur rounds decimal input', () => {
    const { input, onChange } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '99.6' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(100);
  });

  it('on blur with empty text calls onChange with empty string', () => {
    const { input, onChange } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('on blur with non-numeric text calls onChange with empty string', () => {
    const { input, onChange } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('after blur shows the formatted value again (no longer focused)', () => {
    const { input } = setup({ value: '' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '3000' } });
    fireEvent.blur(input);
    // not focused now -> renders formatted value from prop (still '')
    expect(input.value).toBe('');
  });

  it('Enter key prevents default and calls onEnterDown', () => {
    const onEnterDown = vi.fn();
    const { input } = setup({ value: 100, onEnterDown });
    const prevented = !fireEvent.keyDown(input, { key: 'Enter' });
    expect(onEnterDown).toHaveBeenCalledTimes(1);
    expect(prevented).toBe(true);
  });

  it('Enter key without onEnterDown does not throw (optional chaining)', () => {
    const { input } = setup({ value: 100 });
    expect(() => fireEvent.keyDown(input, { key: 'Enter' })).not.toThrow();
  });

  it('non-Enter key does not call onEnterDown', () => {
    const onEnterDown = vi.fn();
    const { input } = setup({ value: 100, onEnterDown });
    fireEvent.keyDown(input, { key: 'a' });
    expect(onEnterDown).not.toHaveBeenCalled();
  });

  it('syncs displayed formatted text when value prop changes while unfocused', () => {
    const { input, rerender } = setup({ value: 1000 });
    expect(input.value).toContain('1,000');
    rerender(<MatrixPremiumInput value={2500} onChange={vi.fn()} ariaLabel="premium-input" />);
    expect(input.value).toContain('2,500');
  });

  it('does not reformat text while focused even when value prop changes', () => {
    const onChange = vi.fn();
    const { input, rerender } = setup({ value: 1000, onChange });
    fireEvent.focus(input);
    expect(input).toHaveValue('1000');
    // prop changes while focused -> effect skips setText because focused is true
    rerender(<MatrixPremiumInput value={9999} onChange={onChange} ariaLabel="premium-input" />);
    // text stays as the focused raw representation of the original value
    expect(input).toHaveValue('1000');
  });
});
