import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

import MatrixNumInput from '../MatrixNumInput';

describe('MatrixNumInput', () => {
  it('renders with an aria label and value', () => {
    render(<MatrixNumInput value={42} ariaLabel="Premium" onChange={vi.fn()} />);
    const input = screen.getByLabelText('Premium');
    expect(input).toHaveValue(42);
  });

  it('falls back to empty string when value is nullish', () => {
    render(<MatrixNumInput value={null} ariaLabel="Empty" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Empty')).toHaveValue(null);
  });

  it('calls onChange with the raw input value', () => {
    const onChange = vi.fn();
    render(<MatrixNumInput value={1} ariaLabel="Field" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Field'), { target: { value: '99' } });
    expect(onChange).toHaveBeenCalledWith('99');
  });

  it('forwards keyDown and blur handlers', () => {
    const onKeyDown = vi.fn();
    const onBlur = vi.fn();
    render(
      <MatrixNumInput
        value={1}
        ariaLabel="Field"
        onChange={vi.fn()}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
    );
    const input = screen.getByLabelText('Field');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(onKeyDown).toHaveBeenCalled();
    expect(onBlur).toHaveBeenCalled();
  });

  it('supports left alignment, disabled state and placeholder', () => {
    render(
      <MatrixNumInput
        value=""
        ariaLabel="Min"
        onChange={vi.fn()}
        align="left"
        disabled
        placeholder="Min"
        className="custom"
      />
    );
    const input = screen.getByLabelText('Min');
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute('placeholder', 'Min');
  });
});
