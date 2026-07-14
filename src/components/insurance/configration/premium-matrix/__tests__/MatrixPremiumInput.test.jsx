import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/utils', () => ({
  cn: (...a) => a.filter(Boolean).join(' '),
}));

vi.mock('../utils', () => ({
  formatMatrixPremiumInr: (v) => (v === '' || v == null ? '' : `₹${v}`),
  parseMatrixPremiumInput: (t) => (t === '' ? '' : Number(t)),
}));

import MatrixPremiumInput from '../MatrixPremiumInput';

describe('MatrixPremiumInput', () => {
  it('renders formatted value when not focused', () => {
    render(<MatrixPremiumInput value={5000} onChange={vi.fn()} ariaLabel="prem" />);
    expect(screen.getByLabelText('prem')).toHaveValue('₹5000');
  });

  it('renders empty string for null value', () => {
    render(<MatrixPremiumInput value={null} onChange={vi.fn()} ariaLabel="prem" />);
    expect(screen.getByLabelText('prem')).toHaveValue('');
  });

  it('renders empty for empty-string value', () => {
    render(<MatrixPremiumInput value="" onChange={vi.fn()} ariaLabel="prem" />);
    expect(screen.getByLabelText('prem')).toHaveValue('');
  });

  it('focus shows raw text, change + blur fires onChange with parsed value', () => {
    const onChange = vi.fn();
    render(<MatrixPremiumInput value={5000} onChange={onChange} ariaLabel="prem" />);
    const input = screen.getByLabelText('prem');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '7000' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(7000);
  });

  it('blur with empty text fires onChange with empty string', () => {
    const onChange = vi.fn();
    render(<MatrixPremiumInput value={5000} onChange={onChange} ariaLabel="prem" />);
    const input = screen.getByLabelText('prem');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('Enter key calls onEnterDown', () => {
    const onEnterDown = vi.fn();
    render(
      <MatrixPremiumInput
        value={5000}
        onChange={vi.fn()}
        ariaLabel="prem"
        onEnterDown={onEnterDown}
      />
    );
    fireEvent.keyDown(screen.getByLabelText('prem'), { key: 'Enter' });
    expect(onEnterDown).toHaveBeenCalled();
  });

  it('Enter without onEnterDown does not throw', () => {
    render(<MatrixPremiumInput value={5000} onChange={vi.fn()} ariaLabel="prem" />);
    fireEvent.keyDown(screen.getByLabelText('prem'), { key: 'Enter' });
    expect(screen.getByLabelText('prem')).toBeInTheDocument();
  });

  it('other keys do not call onEnterDown', () => {
    const onEnterDown = vi.fn();
    render(
      <MatrixPremiumInput
        value={5000}
        onChange={vi.fn()}
        ariaLabel="prem"
        onEnterDown={onEnterDown}
      />
    );
    fireEvent.keyDown(screen.getByLabelText('prem'), { key: 'a' });
    expect(onEnterDown).not.toHaveBeenCalled();
  });

  it('focus seeds raw text from numeric value (String path)', () => {
    render(<MatrixPremiumInput value={1234} onChange={vi.fn()} ariaLabel="prem" />);
    const input = screen.getByLabelText('prem');
    fireEvent.focus(input);
    expect(input).toHaveValue('1234');
  });

  it('focus with empty value seeds empty text', () => {
    render(<MatrixPremiumInput value="" onChange={vi.fn()} ariaLabel="prem" />);
    const input = screen.getByLabelText('prem');
    fireEvent.focus(input);
    expect(input).toHaveValue('');
  });

  it('respects disabled prop', () => {
    render(<MatrixPremiumInput value={5000} onChange={vi.fn()} ariaLabel="prem" disabled />);
    expect(screen.getByLabelText('prem')).toBeDisabled();
  });
});
