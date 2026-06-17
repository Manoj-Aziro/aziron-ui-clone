import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

vi.mock('lucide-react', () => ({
  Check: () => <span data-testid="check-icon" />,
  Edit2: () => <span data-testid="edit-icon" />,
  X: () => <span data-testid="x-icon" />,
}));

vi.mock('../MatrixNumInput', () => ({
  default: ({ ariaLabel, value, onChange }) => (
    <input
      aria-label={ariaLabel}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

import AgeBandCell from '../AgeBandCell';

const BAND = { ageFrom: 18, ageTo: 25 };

describe('AgeBandCell', () => {
  it('renders the read-only view with an edit button', () => {
    const onStartEdit = vi.fn();
    render(<AgeBandCell band={BAND} onStartEdit={onStartEdit} />);
    expect(screen.getByText('18–25 yrs')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Edit age band 18–25'));
    expect(onStartEdit).toHaveBeenCalled();
  });

  it('hides the edit button when showEditButton is false', () => {
    render(<AgeBandCell band={BAND} showEditButton={false} dimmed />);
    expect(screen.queryByLabelText(/Edit age band/)).not.toBeInTheDocument();
  });

  it('renders editing inputs and fires save/cancel', () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<AgeBandCell band={BAND} editing onSave={onSave} onCancel={onCancel} />);
    fireEvent.click(screen.getByLabelText('Save age band'));
    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(onSave).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });

  it('reports numeric and cleared changes for both age inputs', () => {
    const onChange = vi.fn();
    render(<AgeBandCell band={BAND} editing onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Minimum age'), { target: { value: '20' } });
    expect(onChange).toHaveBeenCalledWith({ ageFrom: 20 });
    fireEvent.change(screen.getByLabelText('Maximum age'), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith({ ageTo: '' });
  });

  it('uses default no-op handlers in editing mode without throwing', () => {
    // No handlers passed -> the default () => {} props are invoked.
    render(<AgeBandCell band={BAND} editing />);
    fireEvent.change(screen.getByLabelText('Minimum age'), { target: { value: '21' } });
    fireEvent.change(screen.getByLabelText('Maximum age'), { target: { value: '30' } });
    fireEvent.click(screen.getByLabelText('Save age band'));
    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(screen.getByLabelText('Minimum age')).toBeInTheDocument();
  });

  it('uses the default onStartEdit handler in read-only mode without throwing', () => {
    render(<AgeBandCell band={BAND} />);
    expect(() => fireEvent.click(screen.getByLabelText('Edit age band 18–25'))).not.toThrow();
  });

  it('renders with all defaults (no props beyond band)', () => {
    render(<AgeBandCell band={BAND} />);
    expect(screen.getByText('18–25 yrs')).toBeInTheDocument();
  });
});
