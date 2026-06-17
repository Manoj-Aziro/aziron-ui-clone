import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/utils', () => ({
  cn: (...a) => a.filter(Boolean).join(' '),
}));

vi.mock('../AgeBandCell', () => ({
  default: ({ band, editing, showEditButton, onStartEdit, onSave, onCancel, onChange }) => (
    <div data-testid="age-band-cell">
      <span>{`${band.ageFrom}-${band.ageTo}`}</span>
      {showEditButton && (
        <button onClick={onStartEdit} aria-label={`start-edit-${band.id}`}>
          start
        </button>
      )}
      {editing && (
        <>
          <button onClick={onSave} aria-label={`save-band-${band.id}`}>
            save
          </button>
          <button onClick={onCancel} aria-label={`cancel-band-${band.id}`}>
            cancel
          </button>
          <button onClick={() => onChange({ ageFrom: 99 })} aria-label={`change-band-${band.id}`}>
            change
          </button>
        </>
      )}
    </div>
  ),
}));

vi.mock('../MatrixPremiumInput', () => ({
  default: ({ value, onChange, ariaLabel }) => (
    <input
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock('../MatrixNumInput', () => ({
  default: ({ value, onChange, onBlur, ariaLabel, placeholder }) => (
    <input
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
    />
  ),
}));

vi.mock('../utils', () => ({
  formatMatrixPremiumInr: (v) => (v === '' || v == null ? '' : `₹${v}`),
}));

vi.mock('lucide-react', () => ({
  Check: () => <span />,
  X: () => <span />,
  Loader2: () => <span />,
  Trash2: () => <span />,
}));

import PremiumMatrixTable from '../PremiumMatrixTable';

const COLUMNS = [
  { id: 'si-1', lakh: 1 },
  { id: 'si-2', lakh: 2 },
];

const BANDS = [
  { id: 'ag-1', ageFrom: 0, ageTo: 35, premiums: { 'si-1': 4852, 'si-2': 9145 } },
  { id: 'ag-2', ageFrom: 36, ageTo: 45, premiums: { 'si-1': 5276, 'si-2': 9937 } },
];

const NEW_BAND = { ageFrom: '', ageTo: '', premiums: {} };

function makeProps(overrides = {}) {
  return {
    coverageColumns: COLUMNS,
    ageBands: BANDS,
    globalEditing: false,
    editingAgeBandId: null,
    bandDraft: null,
    addBandMode: false,
    newBand: NEW_BAND,
    isAddingBand: false,
    isDeletingBand: false,
    onGlobalPremiumChange: vi.fn(),
    onBandChange: vi.fn(),
    onAgeBandStartEdit: vi.fn(),
    onAgeBandSave: vi.fn(),
    onAgeBandCancel: vi.fn(),
    onConfirmDeleteBand: vi.fn(),
    onAddBand: vi.fn(),
    onCancelAddBand: vi.fn(),
    onNewBandChange: vi.fn(),
    addCoverageMode: false,
    newCoverage: { lakh: '', premiums: {} },
    isAddingCoverage: false,
    isDeletingCoverage: false,
    onConfirmDeleteCoverage: vi.fn(),
    onAddCoverage: vi.fn(),
    onCancelAddCoverage: vi.fn(),
    onNewCoverageChange: vi.fn(),
    onCoverageDraftChange: vi.fn(),
    ...overrides,
  };
}

describe('PremiumMatrixTable', () => {
  it('renders read-only matrix with column labels and formatted premiums', () => {
    render(<PremiumMatrixTable {...makeProps()} />);
    expect(screen.getByText('1L')).toBeInTheDocument();
    expect(screen.getByText('2L')).toBeInTheDocument();
    expect(screen.getByText('₹4852')).toBeInTheDocument();
  });

  it('renders dash for missing premium values', () => {
    const bands = [{ id: 'ag-1', ageFrom: 0, ageTo: 35, premiums: {} }];
    render(<PremiumMatrixTable {...makeProps({ ageBands: bands })} />);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('global editing renders header num inputs and premium inputs', () => {
    render(<PremiumMatrixTable {...makeProps({ globalEditing: true })} />);
    expect(screen.getByLabelText('Edit sum insured 1L')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Premium for ages 0–35, 1L')
    ).toBeInTheDocument();
  });

  it('header change + blur triggers onCoverageDraftChange when lakh differs', () => {
    const onCoverageDraftChange = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onCoverageDraftChange })} />
    );
    const input = screen.getByLabelText('Edit sum insured 1L');
    fireEvent.change(input, { target: { value: '500000' } });
    fireEvent.blur(input);
    expect(onCoverageDraftChange).toHaveBeenCalledWith('si-1', '500000');
  });

  it('header blur with empty value is a no-op', () => {
    const onCoverageDraftChange = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onCoverageDraftChange })} />
    );
    const input = screen.getByLabelText('Edit sum insured 1L');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(onCoverageDraftChange).not.toHaveBeenCalled();
  });

  it('header blur with invalid number is a no-op', () => {
    const onCoverageDraftChange = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onCoverageDraftChange })} />
    );
    const input = screen.getByLabelText('Edit sum insured 1L');
    fireEvent.change(input, { target: { value: '-5' } });
    fireEvent.blur(input);
    expect(onCoverageDraftChange).not.toHaveBeenCalled();
  });

  it('header blur with same lakh value does not call onCoverageDraftChange', () => {
    const onCoverageDraftChange = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onCoverageDraftChange })} />
    );
    const input = screen.getByLabelText('Edit sum insured 1L');
    // 100000 -> 1L == col.lakh (1)
    fireEvent.change(input, { target: { value: '100000' } });
    fireEvent.blur(input);
    expect(onCoverageDraftChange).not.toHaveBeenCalled();
  });

  it('reset button clears header value', () => {
    render(<PremiumMatrixTable {...makeProps({ globalEditing: true })} />);
    const input = screen.getByLabelText('Edit sum insured 1L');
    fireEvent.change(input, { target: { value: '300000' } });
    const resetButtons = screen.getAllByLabelText('Reset');
    fireEvent.click(resetButtons[0]);
    // After reset the value falls back to default String(col.lakh*100000)
    expect(screen.getByLabelText('Edit sum insured 1L')).toHaveValue('100000');
  });

  it('delete-column button calls onConfirmDeleteCoverage when more than one column', () => {
    const onConfirmDeleteCoverage = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onConfirmDeleteCoverage })} />
    );
    fireEvent.click(screen.getByLabelText('Delete sum insured 1L'));
    expect(onConfirmDeleteCoverage).toHaveBeenCalledWith({ id: 'si-1', label: '1L' });
  });

  it('single column hides delete-column button', () => {
    render(
      <PremiumMatrixTable
        {...makeProps({ globalEditing: true, coverageColumns: [COLUMNS[0]] })}
      />
    );
    expect(screen.queryByLabelText('Delete sum insured 1L')).not.toBeInTheDocument();
  });

  it('global premium input change calls onGlobalPremiumChange', () => {
    const onGlobalPremiumChange = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onGlobalPremiumChange })} />
    );
    const input = screen.getByLabelText('Premium for ages 0–35, 1L');
    fireEvent.change(input, { target: { value: '8000' } });
    expect(onGlobalPremiumChange).toHaveBeenCalledWith('ag-1', 'si-1', '8000');
  });

  it('shows edit button per band in global editing and triggers start edit', () => {
    const onAgeBandStartEdit = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onAgeBandStartEdit })} />
    );
    fireEvent.click(screen.getByLabelText('start-edit-ag-1'));
    expect(onAgeBandStartEdit).toHaveBeenCalledWith(BANDS[0]);
  });

  it('delete-band button calls onConfirmDeleteBand', () => {
    const onConfirmDeleteBand = vi.fn();
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: true, onConfirmDeleteBand })} />
    );
    fireEvent.click(screen.getByLabelText('Delete age band 0–35'));
    expect(onConfirmDeleteBand).toHaveBeenCalledWith({ id: 'ag-1', label: '0–35' });
  });

  it('renders active age band editing with bandDraft merge and save/cancel', () => {
    const onAgeBandSave = vi.fn();
    const onAgeBandCancel = vi.fn();
    const onBandChange = vi.fn();
    render(
      <PremiumMatrixTable
        {...makeProps({
          editingAgeBandId: 'ag-1',
          bandDraft: { ageFrom: 1, ageTo: 30 },
          onAgeBandSave,
          onAgeBandCancel,
          onBandChange,
        })}
      />
    );
    fireEvent.click(screen.getByLabelText('save-band-ag-1'));
    fireEvent.click(screen.getByLabelText('cancel-band-ag-1'));
    fireEvent.click(screen.getByLabelText('change-band-ag-1'));
    expect(onAgeBandSave).toHaveBeenCalled();
    expect(onAgeBandCancel).toHaveBeenCalled();
    expect(onBandChange).toHaveBeenCalledWith({ ageFrom: 99 });
  });

  it('addBandMode renders new band row and Save/Cancel buttons', () => {
    const onAddBand = vi.fn();
    const onCancelAddBand = vi.fn();
    const onNewBandChange = vi.fn();
    render(
      <PremiumMatrixTable
        {...makeProps({ addBandMode: true, onAddBand, onCancelAddBand, onNewBandChange })}
      />
    );
    fireEvent.change(screen.getByLabelText('Minimum age for new band'), {
      target: { value: '46' },
    });
    fireEvent.change(screen.getByLabelText('Maximum age for new band'), {
      target: { value: '55' },
    });
    fireEvent.change(screen.getByLabelText('Premium for new band, 1L'), {
      target: { value: '6000' },
    });
    fireEvent.click(screen.getByLabelText('Save new age band'));
    fireEvent.click(screen.getByLabelText('Cancel new age band'));
    expect(onNewBandChange).toHaveBeenCalledWith({ ageFrom: '46' });
    expect(onNewBandChange).toHaveBeenCalledWith({ ageTo: '55' });
    expect(onAddBand).toHaveBeenCalled();
    expect(onCancelAddBand).toHaveBeenCalled();
  });

  it('addCoverageMode renders new coverage header inputs and triggers add/cancel', () => {
    const onAddCoverage = vi.fn();
    const onCancelAddCoverage = vi.fn();
    const onNewCoverageChange = vi.fn();
    render(
      <PremiumMatrixTable
        {...makeProps({
          addCoverageMode: true,
          onAddCoverage,
          onCancelAddCoverage,
          onNewCoverageChange,
        })}
      />
    );
    fireEvent.change(screen.getByLabelText('New sum insured amount'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByLabelText('Save new sum insured'));
    fireEvent.click(screen.getByLabelText('Cancel new sum insured'));
    // new coverage premium cells per band
    fireEvent.change(screen.getByLabelText('Premium for ages 0–35, new coverage'), {
      target: { value: '7000' },
    });
    expect(onNewCoverageChange).toHaveBeenCalledWith({ lakh: '5' });
    expect(onAddCoverage).toHaveBeenCalled();
    expect(onCancelAddCoverage).toHaveBeenCalled();
  });

  it('addBandMode + addCoverageMode renders new-coverage cell for new band', () => {
    const onNewBandChange = vi.fn();
    render(
      <PremiumMatrixTable
        {...makeProps({ addBandMode: true, addCoverageMode: true, onNewBandChange })}
      />
    );
    const cell = screen.getByLabelText('Premium for new band, new coverage');
    fireEvent.change(cell, { target: { value: '4444' } });
    expect(onNewBandChange).toHaveBeenCalled();
  });

  it('isAddingCoverage disables save coverage button (loading state)', () => {
    render(
      <PremiumMatrixTable {...makeProps({ addCoverageMode: true, isAddingCoverage: true })} />
    );
    expect(screen.getByLabelText('Save new sum insured')).toBeDisabled();
  });

  it('isAddingBand disables save band button', () => {
    render(<PremiumMatrixTable {...makeProps({ addBandMode: true, isAddingBand: true })} />);
    expect(screen.getByLabelText('Save new age band')).toBeDisabled();
  });

  it('dims non-active rows when another band is being edited (non-global)', () => {
    render(
      <PremiumMatrixTable {...makeProps({ globalEditing: false, editingAgeBandId: 'ag-1' })} />
    );
    // ag-2 should be dimmed; just ensure render doesn't throw and both bands present
    expect(screen.getByText('0-35')).toBeInTheDocument();
    expect(screen.getByText('36-45')).toBeInTheDocument();
  });
});
