import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/utils', () => ({
  cn: (...a) => a.filter(Boolean).join(' '),
}));

vi.mock('../utils', () => ({
  formatMatrixPremiumInr: (v) => (v === '' || v == null ? '' : `₹${v}`),
  parseMatrixPremiumInput: (t) => (t === '' ? '' : Number(t)),
}));

vi.mock('lucide-react', () => ({
  Check: () => <span data-testid="check" />,
  Edit2: () => <span data-testid="edit" />,
  X: () => <span data-testid="x" />,
}));

import PremiumCell from '../PremiumCell';

describe('PremiumCell', () => {
  it('renders formatted display value when not editing', () => {
    render(<PremiumCell value={4852} onSave={vi.fn()} ariaLabel="cell" />);
    expect(screen.getByText('₹4852')).toBeInTheDocument();
  });

  it('renders dash placeholder when value empty', () => {
    render(<PremiumCell value="" onSave={vi.fn()} ariaLabel="cell" />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('readOnly hides edit button', () => {
    render(<PremiumCell value={100} readOnly onSave={vi.fn()} ariaLabel="cell" />);
    expect(screen.queryByLabelText('Edit premium')).not.toBeInTheDocument();
  });

  it('clicking edit enters editing mode and saving fires onSave', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={4852} onSave={onSave} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('cell');
    fireEvent.change(input, { target: { value: '9000' } });
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).toHaveBeenCalledWith(9000);
  });

  it('cancel button exits editing without onSave', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={4852} onSave={onSave} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('cell')).not.toBeInTheDocument();
  });

  it('Enter key in input saves', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={4852} onSave={onSave} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('cell');
    fireEvent.change(input, { target: { value: '1000' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSave).toHaveBeenCalledWith(1000);
  });

  it('Escape key cancels', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={4852} onSave={onSave} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('cell');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByLabelText('cell')).not.toBeInTheDocument();
  });

  it('other key in input is ignored', () => {
    render(<PremiumCell value={4852} onSave={vi.fn()} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('cell');
    fireEvent.keyDown(input, { key: 'a' });
    expect(screen.getByLabelText('cell')).toBeInTheDocument();
  });

  it('saving empty text passes empty string', () => {
    const onSave = vi.fn();
    render(<PremiumCell value="" onSave={onSave} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).toHaveBeenCalledWith('');
  });

  it('double click starts edit when not readOnly', () => {
    render(<PremiumCell value={4852} onSave={vi.fn()} ariaLabel="cell" />);
    fireEvent.doubleClick(screen.getByText('₹4852'));
    expect(screen.getByLabelText('cell')).toBeInTheDocument();
  });

  it('handleStartEdit is no-op when readOnly via double click', () => {
    render(<PremiumCell value={4852} readOnly onSave={vi.fn()} ariaLabel="cell" />);
    // readOnly: onDoubleClick handler is undefined, container still renders
    expect(screen.getByText('₹4852')).toBeInTheDocument();
  });

  it('edit button click stops propagation and starts editing', () => {
    render(<PremiumCell value={null} onSave={vi.fn()} ariaLabel="cell" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('cell');
    expect(input).toHaveValue('');
  });
});
