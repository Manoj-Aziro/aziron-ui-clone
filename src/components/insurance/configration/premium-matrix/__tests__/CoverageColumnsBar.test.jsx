import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  Plus: () => <span data-testid="plus-icon" />,
}));

vi.mock('../MatrixStatusChip', () => ({
  default: () => <span data-testid="status-chip" />,
}));

const dialogMocks = vi.hoisted(() => ({ last: null }));

vi.mock('../ManageCoverageDialog', () => ({
  default: (props) => {
    dialogMocks.last = props;
    return props.open ? (
      <div data-testid="manage-dialog">
        <button onClick={() => props.onRemove({ id: 'c1', lakh: 1 })}>remove-col</button>
        <button onClick={props.onClose}>close-dialog</button>
      </div>
    ) : null;
  },
}));

vi.mock('../utils', () => ({
  coverageColumnLabel: (lakh) => `${lakh}L`,
  coverageColumnsSummary: (cols) => `${cols.length} cols`,
  coverageSumInsuredInr: (lakh) => `₹${lakh}00000`,
}));

import CoverageColumnsBar from '../CoverageColumnsBar';

const COLUMNS = [
  { id: 'c1', lakh: 1 },
  { id: 'c2', lakh: 2 },
  { id: 'c3', lakh: 3 },
];
const MATRIX = { ageBands: [], coverageColumns: COLUMNS };

function setup(overrides = {}) {
  const props = {
    columns: COLUMNS,
    matrix: MATRIX,
    editing: false,
    manageOpen: false,
    onManageOpenChange: vi.fn(),
    onChangeLakh: vi.fn(),
    onRemove: vi.fn(),
    onAdd: vi.fn(),
    onAddInline: null,
    canRemove: true,
    onAddBand: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<CoverageColumnsBar {...props} />) };
}

describe('CoverageColumnsBar', () => {
  it('renders the column count, summary and coverage chips', () => {
    setup();
    expect(screen.getByText(/sum insured amounts/)).toBeInTheDocument();
    expect(screen.getAllByText('3 cols').length).toBeGreaterThan(0);
    expect(screen.getByText('1L')).toBeInTheDocument();
    expect(screen.getByTestId('status-chip')).toBeInTheDocument();
  });

  it('uses singular "amount" wording for a single column', () => {
    setup({ columns: [{ id: 'c1', lakh: 1 }] });
    expect(screen.getByText(/sum insured amount$/)).toBeInTheDocument();
  });

  it('opens the manage dialog via Edit sum insured', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Edit sum insured'));
    expect(props.onManageOpenChange).toHaveBeenCalledWith(true);
  });

  it('falls back to onAdd when onAddInline is not provided', () => {
    const { props } = setup({ onAddInline: null });
    fireEvent.click(screen.getByText('Add amount'));
    expect(props.onAdd).toHaveBeenCalled();
  });

  it('uses onAddInline when provided', () => {
    const onAddInline = vi.fn();
    setup({ onAddInline });
    fireEvent.click(screen.getByText('Add amount'));
    expect(onAddInline).toHaveBeenCalled();
  });

  it('fires onAddBand from the add age band button', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Add age band'));
    expect(props.onAddBand).toHaveBeenCalled();
  });

  it('disables add buttons when editing', () => {
    setup({ editing: true });
    expect(screen.getByText('Add amount').closest('button')).toBeDisabled();
    expect(screen.getByText('Add age band').closest('button')).toBeDisabled();
  });

  it('removing a column keeps the dialog open above the minimum threshold', () => {
    const { props } = setup({ manageOpen: true });
    fireEvent.click(screen.getByText('remove-col'));
    expect(props.onRemove).toHaveBeenCalled();
    // 3 columns -> not <= 2 -> dialog stays open (no extra close call)
    expect(props.onManageOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('removing a column auto-closes the dialog at the minimum threshold', () => {
    const { props } = setup({
      manageOpen: true,
      columns: [
        { id: 'c1', lakh: 1 },
        { id: 'c2', lakh: 2 },
      ],
    });
    fireEvent.click(screen.getByText('remove-col'));
    expect(props.onManageOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes the dialog through onClose', () => {
    const { props } = setup({ manageOpen: true });
    fireEvent.click(screen.getByText('close-dialog'));
    expect(props.onManageOpenChange).toHaveBeenCalledWith(false);
  });
});
