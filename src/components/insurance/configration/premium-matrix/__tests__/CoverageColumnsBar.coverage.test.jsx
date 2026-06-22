import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// Mock lucide-react icons used by the component to tiny stubs.
vi.mock('lucide-react', () => ({
  Plus: (props) => <svg data-testid="icon-plus" {...props} />,
}));

// Mock the MatrixStatusChip child so we can assert it receives the matrix prop
// without pulling in its full validation logic.
vi.mock('../MatrixStatusChip', () => ({
  default: ({ matrix }) => (
    <span data-testid="status-chip" data-has-matrix={matrix ? 'yes' : 'no'} />
  ),
}));

// Mock ManageCoverageDialog with a controllable stub that exposes the props
// CoverageColumnsBar wires into it, including the wrapped onRemove handler.
vi.mock('../ManageCoverageDialog', () => ({
  default: ({
    open,
    columns,
    canRemove,
    onClose,
    onAdd,
    onChangeLakh,
    onRemove,
    isAdding,
    isDeleting,
  }) => (
    <div
      data-testid="manage-dialog"
      data-open={open ? 'open' : 'closed'}
      data-can-remove={canRemove ? 'yes' : 'no'}
      data-columns={columns.length}
      data-adding={isAdding ? 'yes' : 'no'}
      data-deleting={isDeleting ? 'yes' : 'no'}
    >
      <button type="button" data-testid="dialog-close" onClick={onClose}>
        close
      </button>
      <button type="button" data-testid="dialog-add" onClick={onAdd}>
        add
      </button>
      <button type="button" data-testid="dialog-change" onClick={() => onChangeLakh(1, 5)}>
        change
      </button>
      {columns.map((c) => (
        <button
          type="button"
          key={c.id}
          data-testid={`dialog-remove-${c.id}`}
          onClick={() => onRemove(c)}
        >
          remove {c.id}
        </button>
      ))}
    </div>
  ),
}));

import CoverageColumnsBar from '../CoverageColumnsBar';

const makeColumns = (lakhs) => lakhs.map((lakh, i) => ({ id: i + 1, lakh }));

const baseMatrix = {
  coverageColumns: makeColumns([1, 2]),
  ageBands: [{ id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 100, 2: 200 } }],
};

const renderBar = (overrides = {}) => {
  const props = {
    columns: makeColumns([1, 2, 5]),
    matrix: baseMatrix,
    editing: false,
    manageOpen: false,
    onManageOpenChange: vi.fn(),
    onChangeLakh: vi.fn(),
    onRemove: vi.fn(),
    onAdd: vi.fn(),
    canRemove: true,
    isAddingColumn: false,
    isDeletingColumn: false,
    ...overrides,
  };
  return { props, ...render(<CoverageColumnsBar {...props} />) };
};

describe('CoverageColumnsBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the step heading with plural "amounts" for multiple columns', () => {
    renderBar({ columns: makeColumns([1, 2, 5]) });
    expect(screen.getByText('Step 1 ·')).toBeInTheDocument();
    // count
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('sum insured amounts')).toBeInTheDocument();
  });

  it('renders singular "amount" for exactly one column', () => {
    renderBar({ columns: makeColumns([1]) });
    expect(screen.getByText('sum insured amount')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('renders the MatrixStatusChip with the provided matrix', () => {
    renderBar();
    const chip = screen.getByTestId('status-chip');
    expect(chip).toBeInTheDocument();
    expect(chip).toHaveAttribute('data-has-matrix', 'yes');
  });

  it('renders a summary line and uses it as the title attribute', () => {
    renderBar({ columns: makeColumns([1, 2, 5]) });
    // coverageColumnsSummary -> "1L, 2L, 5L"
    const summaryEls = screen.getAllByText('1L, 2L, 5L');
    expect(summaryEls.length).toBeGreaterThan(0);
    const summaryP = summaryEls.find((el) => el.tagName.toLowerCase() === 'p');
    expect(summaryP).toBeTruthy();
    expect(summaryP).toHaveAttribute('title', '1L, 2L, 5L');
  });

  it('renders one list item per column with label and tooltip', () => {
    renderBar({ columns: makeColumns([1, 10]) });
    const list = screen.getByRole('list', { name: 'Sum insured amounts' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('1L');
    expect(items[0]).toHaveAttribute('title', '₹1,00,000');
    expect(items[1]).toHaveTextContent('10L');
    expect(items[1]).toHaveAttribute('title', '₹10,00,000');
  });

  it('renders empty list when no columns and shows "No coverage tiers" summary', () => {
    renderBar({ columns: [] });
    const list = screen.getByRole('list', { name: 'Sum insured amounts' });
    expect(within(list).queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getAllByText('No coverage tiers').length).toBeGreaterThan(0);
  });

  it('calls onManageOpenChange(true) when "Edit sum insured" is clicked', () => {
    const { props } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Edit sum insured' }));
    expect(props.onManageOpenChange).toHaveBeenCalledTimes(1);
    expect(props.onManageOpenChange).toHaveBeenCalledWith(true);
  });

  it('calls onAdd when the "Add amount" button is clicked', () => {
    const { props } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: /Add amount/ }));
    expect(props.onAdd).toHaveBeenCalledTimes(1);
  });

  it('disables the Add button while isAddingColumn is true', () => {
    renderBar({ isAddingColumn: true });
    expect(screen.getByRole('button', { name: /Add amount/ })).toBeDisabled();
  });

  it('enables the Add button when isAddingColumn is false', () => {
    renderBar({ isAddingColumn: false });
    expect(screen.getByRole('button', { name: /Add amount/ })).not.toBeDisabled();
  });

  it('forwards open / canRemove / column count / loading flags to ManageCoverageDialog', () => {
    renderBar({
      columns: makeColumns([1, 2]),
      manageOpen: true,
      canRemove: false,
      isAddingColumn: true,
      isDeletingColumn: true,
    });
    const dialog = screen.getByTestId('manage-dialog');
    expect(dialog).toHaveAttribute('data-open', 'open');
    expect(dialog).toHaveAttribute('data-can-remove', 'no');
    expect(dialog).toHaveAttribute('data-columns', '2');
    expect(dialog).toHaveAttribute('data-adding', 'yes');
    expect(dialog).toHaveAttribute('data-deleting', 'yes');
  });

  it('closes the dialog via onClose -> onManageOpenChange(false)', () => {
    const { props } = renderBar({ manageOpen: true });
    fireEvent.click(screen.getByTestId('dialog-close'));
    expect(props.onManageOpenChange).toHaveBeenCalledWith(false);
  });

  it('forwards dialog onAdd and onChangeLakh through to the parent handlers', () => {
    const { props } = renderBar({ manageOpen: true });
    fireEvent.click(screen.getByTestId('dialog-add'));
    expect(props.onAdd).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('dialog-change'));
    expect(props.onChangeLakh).toHaveBeenCalledWith(1, 5);
  });

  it('removes a column and auto-closes the dialog when 2 or fewer columns remain', () => {
    const columns = makeColumns([1, 2]); // length === 2 -> should close
    const { props } = renderBar({ columns, manageOpen: true });
    fireEvent.click(screen.getByTestId('dialog-remove-1'));
    expect(props.onRemove).toHaveBeenCalledWith(columns[0]);
    expect(props.onManageOpenChange).toHaveBeenCalledWith(false);
  });

  it('removes a column without closing the dialog when more than 2 columns remain', () => {
    const columns = makeColumns([1, 2, 5]); // length === 3 -> stays open
    const { props } = renderBar({ columns, manageOpen: true });
    fireEvent.click(screen.getByTestId('dialog-remove-2'));
    expect(props.onRemove).toHaveBeenCalledWith(columns[1]);
    expect(props.onManageOpenChange).not.toHaveBeenCalled();
  });

  it('uses default values for isAddingColumn/isDeletingColumn when omitted', () => {
    render(
      <CoverageColumnsBar
        columns={makeColumns([1, 2])}
        matrix={baseMatrix}
        editing={false}
        manageOpen={false}
        onManageOpenChange={vi.fn()}
        onChangeLakh={vi.fn()}
        onRemove={vi.fn()}
        onAdd={vi.fn()}
        canRemove
      />
    );
    const dialog = screen.getByTestId('manage-dialog');
    expect(dialog).toHaveAttribute('data-adding', 'no');
    expect(dialog).toHaveAttribute('data-deleting', 'no');
    expect(screen.getByRole('button', { name: /Add amount/ })).not.toBeDisabled();
  });
});
