import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) =>
    open ? (
      <div data-testid="dialog">
        <button data-testid="close-overlay" onClick={() => onOpenChange?.(false)}>
          close
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
}));

vi.mock('lucide-react', () => ({
  Trash2: () => <span data-testid="trash" />,
}));

vi.mock('../utils', () => ({
  coverageColumnLabel: (lakh) => `${lakh}L`,
  rupeesToLakh: (r) => {
    const n = Number(r);
    if (!n || Number.isNaN(n)) return 0;
    return n / 100000;
  },
}));

import ManageCoveragesDialog from '../ManageCoverageDialog';

const COLUMNS = [
  { id: 'si-1', lakh: 1 },
  { id: 'si-2', lakh: 2 },
];

function makeProps(overrides = {}) {
  return {
    open: true,
    columns: COLUMNS,
    canRemove: true,
    onClose: vi.fn(),
    onAdd: vi.fn(),
    onChangeLakh: vi.fn(),
    onRemove: vi.fn(),
    isAdding: false,
    isDeleting: false,
    ...overrides,
  };
}

describe('ManageCoveragesDialog', () => {
  it('renders nothing when closed', () => {
    render(<ManageCoveragesDialog {...makeProps({ open: false })} />);
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('renders title and rows when open', () => {
    render(<ManageCoveragesDialog {...makeProps()} />);
    expect(screen.getByText('Edit sum insured columns')).toBeInTheDocument();
    expect(screen.getAllByLabelText(/Sum insured in rupees/).length).toBe(2);
  });

  it('Done button calls onClose', () => {
    const onClose = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onClose })} />);
    fireEvent.click(screen.getByText('Done'));
    expect(onClose).toHaveBeenCalled();
  });

  it('overlay close calls onClose', () => {
    const onClose = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onClose })} />);
    fireEvent.click(screen.getByTestId('close-overlay'));
    expect(onClose).toHaveBeenCalled();
  });

  it('blur with valid distinct value calls onChangeLakh', () => {
    const onChangeLakh = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onChangeLakh })} />);
    const inputs = screen.getAllByLabelText(/Sum insured in rupees/);
    fireEvent.change(inputs[0], { target: { value: '500000' } });
    fireEvent.blur(inputs[0]);
    expect(onChangeLakh).toHaveBeenCalledWith('si-1', 5);
  });

  it('blur with invalid value (zero) shows error and does not call onChangeLakh', () => {
    const onChangeLakh = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onChangeLakh })} />);
    const inputs = screen.getAllByLabelText(/Sum insured in rupees/);
    fireEvent.change(inputs[0], { target: { value: '0' } });
    fireEvent.blur(inputs[0]);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid sum insured');
    expect(onChangeLakh).not.toHaveBeenCalled();
  });

  it('blur with duplicate value shows already-used error', () => {
    const onChangeLakh = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onChangeLakh })} />);
    const inputs = screen.getAllByLabelText(/Sum insured in rupees/);
    // change si-1 to match si-2 (200000 => 2L) which already exists
    fireEvent.change(inputs[0], { target: { value: '200000' } });
    fireEvent.blur(inputs[0]);
    expect(screen.getByRole('alert')).toHaveTextContent('already used');
    expect(onChangeLakh).not.toHaveBeenCalled();
  });

  it('Enter key in input applies value', () => {
    const onChangeLakh = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onChangeLakh })} />);
    const inputs = screen.getAllByLabelText(/Sum insured in rupees/);
    fireEvent.change(inputs[0], { target: { value: '700000' } });
    fireEvent.keyDown(inputs[0], { key: 'Enter' });
    expect(onChangeLakh).toHaveBeenCalledWith('si-1', 7);
  });

  it('other key in input does not apply', () => {
    const onChangeLakh = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onChangeLakh })} />);
    const inputs = screen.getAllByLabelText(/Sum insured in rupees/);
    fireEvent.keyDown(inputs[0], { key: 'a' });
    expect(onChangeLakh).not.toHaveBeenCalled();
  });

  it('remove button calls onRemove when canRemove', () => {
    const onRemove = vi.fn();
    render(<ManageCoveragesDialog {...makeProps({ onRemove })} />);
    const removeButtons = screen.getAllByLabelText(/Remove/);
    fireEvent.click(removeButtons[0]);
    expect(onRemove).toHaveBeenCalledWith(COLUMNS[0]);
  });

  it('hides remove buttons when canRemove false', () => {
    render(<ManageCoveragesDialog {...makeProps({ canRemove: false })} />);
    expect(screen.queryByLabelText(/Remove/)).not.toBeInTheDocument();
  });

  it('disables remove buttons when isDeleting', () => {
    render(<ManageCoveragesDialog {...makeProps({ isDeleting: true })} />);
    const removeButtons = screen.getAllByLabelText(/Remove/);
    expect(removeButtons[0]).toBeDisabled();
  });

  it('changing input updates draft (controlled)', () => {
    render(<ManageCoveragesDialog {...makeProps()} />);
    const inputs = screen.getAllByLabelText(/Sum insured in rupees/);
    fireEvent.change(inputs[1], { target: { value: '350000' } });
    expect(inputs[1]).toHaveValue(350000);
  });
});
