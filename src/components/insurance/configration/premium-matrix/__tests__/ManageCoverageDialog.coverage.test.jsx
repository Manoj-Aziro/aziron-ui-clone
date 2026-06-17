import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ManageCoveragesDialog from '../ManageCoverageDialog';

// Mock the dialog UI so the component renders without a portal and so we can
// drive the `onOpenChange` handler directly. We expose it via a button.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, onOpenChange, children }) =>
    open ? (
      <div data-testid="dialog">
        <button
          type="button"
          data-testid="trigger-open-change"
          onClick={() => onOpenChange?.(false)}
        >
          close-via-openchange
        </button>
        <button
          type="button"
          data-testid="trigger-open-change-true"
          onClick={() => onOpenChange?.(true)}
        >
          open-via-openchange
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children, showCloseButton, ...props }) => (
    <div data-testid="dialog-content" {...props}>
      {children}
    </div>
  ),
  DialogTitle: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
}));

// Tiny icon stub.
vi.mock('lucide-react', () => ({
  Trash2: (props) => <svg data-testid="trash-icon" {...props} />,
}));

function makeColumns() {
  // lakh * 100000 yields the rupees draft default.
  return [
    { id: 1, lakh: 1 },
    { id: 2, lakh: 2 },
  ];
}

function setup(overrides = {}) {
  const props = {
    open: true,
    columns: makeColumns(),
    canRemove: true,
    onClose: vi.fn(),
    onAdd: vi.fn(),
    onChangeLakh: vi.fn(),
    onRemove: vi.fn(),
    isAdding: false,
    isDeleting: false,
    ...overrides,
  };
  const utils = render(<ManageCoveragesDialog {...props} />);
  return { props, ...utils };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('ManageCoveragesDialog', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('renders the dialog header, columns and inputs initialised from lakh', () => {
    setup();
    expect(screen.getByText('Edit sum insured columns')).toBeInTheDocument();

    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    const input2 = screen.getByLabelText('Sum insured in rupees for column 2');
    // lakh 1 -> 100000, lakh 2 -> 200000
    expect(input1).toHaveValue(100000);
    expect(input2).toHaveValue(200000);
  });

  it('shows computed labels for each row', () => {
    setup();
    // coverageColumnLabel(rupeesToLakh(100000)) === '1L'
    expect(screen.getByText('1L')).toBeInTheDocument();
    expect(screen.getByText('2L')).toBeInTheDocument();
  });

  it('updates the draft value on input change and recomputes the label', () => {
    setup();
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    fireEvent.change(input1, { target: { value: '500000' } });
    expect(input1).toHaveValue(500000);
    // rupeesToLakh(500000) === 5 -> '5L'
    expect(screen.getByText('5L')).toBeInTheDocument();
  });

  it('applies a valid value on blur and calls onChangeLakh', () => {
    const { props } = setup();
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    fireEvent.change(input1, { target: { value: '500000' } });
    fireEvent.blur(input1);
    expect(props.onChangeLakh).toHaveBeenCalledWith(1, 5);
    // No error alert.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('applies a valid value on Enter keydown', () => {
    const { props } = setup();
    const input2 = screen.getByLabelText('Sum insured in rupees for column 2');
    fireEvent.change(input2, { target: { value: '700000' } });
    fireEvent.keyDown(input2, { key: 'Enter' });
    expect(props.onChangeLakh).toHaveBeenCalledWith(2, 7);
  });

  it('does not apply on a non-Enter keydown', () => {
    const { props } = setup();
    const input2 = screen.getByLabelText('Sum insured in rupees for column 2');
    fireEvent.change(input2, { target: { value: '700000' } });
    fireEvent.keyDown(input2, { key: 'a' });
    expect(props.onChangeLakh).not.toHaveBeenCalled();
  });

  it('shows an error for an invalid (zero / empty) sum insured', () => {
    const { props } = setup();
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    fireEvent.change(input1, { target: { value: '0' } });
    fireEvent.blur(input1);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Enter a valid sum insured');
    expect(props.onChangeLakh).not.toHaveBeenCalled();
  });

  it('shows an error for a non-numeric sum insured', () => {
    const { props } = setup();
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    fireEvent.change(input1, { target: { value: 'abc' } });
    fireEvent.blur(input1);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid sum insured');
    expect(props.onChangeLakh).not.toHaveBeenCalled();
  });

  it('shows a duplicate error when two columns resolve to the same lakh', () => {
    const { props } = setup();
    // Column 2 default is 200000 (lakh 2). Set column 1 to also be 2L.
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    fireEvent.change(input1, { target: { value: '200000' } });
    fireEvent.blur(input1);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('2L is already used.');
    expect(props.onChangeLakh).not.toHaveBeenCalled();
  });

  it('handles a column whose draft is missing by falling back to lakh*100000', () => {
    // Three columns; only edit one so others use the `?? c.lakh * 100000` fallback.
    const columns = [
      { id: 1, lakh: 1 },
      { id: 2, lakh: 2 },
      { id: 3, lakh: 3 },
    ];
    const { props } = setup({ columns });
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    // Set column 1 to 4L (unique) - should apply.
    fireEvent.change(input1, { target: { value: '400000' } });
    fireEvent.blur(input1);
    expect(props.onChangeLakh).toHaveBeenCalledWith(1, 4);
  });

  it('renders remove buttons when canRemove is true and fires onRemove', () => {
    const { props } = setup({ canRemove: true });
    const removeBtn = screen.getByLabelText('Remove 1L');
    fireEvent.click(removeBtn);
    expect(props.onRemove).toHaveBeenCalledWith(props.columns[0]);
  });

  it('hides remove buttons when canRemove is false', () => {
    setup({ canRemove: false });
    expect(screen.queryByLabelText('Remove 1L')).toBeNull();
    expect(screen.queryByTestId('trash-icon')).toBeNull();
  });

  it('disables remove buttons while deleting', () => {
    setup({ isDeleting: true });
    expect(screen.getByLabelText('Remove 1L')).toBeDisabled();
  });

  it('calls onClose when Done is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Done'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when onOpenChange fires with false', () => {
    const { props } = setup();
    fireEvent.click(screen.getByTestId('trigger-open-change'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('does not call onClose when onOpenChange fires with true', () => {
    const { props } = setup();
    fireEvent.click(screen.getByTestId('trigger-open-change-true'));
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('re-initialises the draft and clears errors when reopened with new columns', () => {
    const { props, rerender } = setup();
    // Trigger an error first.
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    fireEvent.change(input1, { target: { value: '0' } });
    fireEvent.blur(input1);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // Close then reopen with fresh columns -> effect resets draft + error.
    rerender(<ManageCoveragesDialog {...props} open={false} />);
    rerender(
      <ManageCoveragesDialog
        {...props}
        open
        columns={[{ id: 9, lakh: 10 }]}
      />
    );
    expect(screen.queryByRole('alert')).toBeNull();
    const reopened = screen.getByLabelText('Sum insured in rupees for column 9');
    expect(reopened).toHaveValue(1000000);
  });

  it('falls back label uses col.lakh when draft resolves to NaN-ish', () => {
    setup();
    const input1 = screen.getByLabelText('Sum insured in rupees for column 1');
    // Empty string -> rupeesToLakh('') is NaN -> `|| col.lakh` fallback -> '1L'.
    fireEvent.change(input1, { target: { value: '' } });
    const row = input1.closest('tr');
    expect(within(row).getByText('1L')).toBeInTheDocument();
  });
});
