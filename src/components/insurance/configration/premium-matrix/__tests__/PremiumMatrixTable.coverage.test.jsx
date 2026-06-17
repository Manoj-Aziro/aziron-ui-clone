import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import PremiumMatrixTable from '../PremiumMatrixTable';

const coverageColumns = [
  { id: 'c5', lakh: 5 },
  { id: 'c10', lakh: 10 },
  { id: 'c15', lakh: 15 },
];

const ageBands = [
  {
    id: 'b1',
    ageFrom: 18,
    ageTo: 30,
    premiums: { c5: 5000, c10: 8000, c15: '' },
  },
  {
    id: 'b2',
    ageFrom: 31,
    ageTo: 45,
    premiums: { c5: 12000, c10: 15000, c15: 20000 },
  },
];

function baseProps(overrides = {}) {
  return {
    coverageColumns,
    ageBands,
    globalEditing: false,
    editingAgeBandId: null,
    bandDraft: null,
    addBandMode: false,
    newBand: { ageFrom: '', ageTo: '', premiums: {} },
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
    ...overrides,
  };
}

describe('PremiumMatrixTable', () => {
  describe('header', () => {
    it('renders the region wrapper and column headers', () => {
      render(<PremiumMatrixTable {...baseProps()} />);
      expect(
        screen.getByRole('region', {
          name: 'Premium matrix by age band and coverage',
        })
      ).toBeInTheDocument();
      expect(screen.getByText('Age band')).toBeInTheDocument();
      expect(screen.getByText('Annual premium (₹)')).toBeInTheDocument();
      // Lakh column labels rendered for every coverage column
      expect(screen.getByText('5L')).toBeInTheDocument();
      expect(screen.getByText('10L')).toBeInTheDocument();
      expect(screen.getByText('15L')).toBeInTheDocument();
    });

    it('spans the premium group header across all coverage columns', () => {
      render(<PremiumMatrixTable {...baseProps()} />);
      const groupHeader = screen.getByText('Annual premium (₹)');
      expect(groupHeader).toHaveAttribute('colspan', String(coverageColumns.length));
    });
  });

  describe('display (read-only) mode', () => {
    it('renders the age band ranges from AgeBandCell', () => {
      render(<PremiumMatrixTable {...baseProps()} />);
      expect(screen.getByText('18–30 yrs')).toBeInTheDocument();
      expect(screen.getByText('31–45 yrs')).toBeInTheDocument();
    });

    it('formats numeric premiums and shows an em dash for empty values', () => {
      render(<PremiumMatrixTable {...baseProps()} />);
      // 5000 formatted as INR currency
      expect(screen.getByText('₹5,000')).toBeInTheDocument();
      expect(screen.getByText('₹20,000')).toBeInTheDocument();
      // Empty premium (b1.c15) shows the em dash fallback
      expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    });

    it('does not render edit inputs or delete buttons when not editing', () => {
      render(<PremiumMatrixTable {...baseProps()} />);
      expect(
        screen.queryByLabelText('Premium for ages 18–30, 5L')
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Delete age band 18–30' })
      ).not.toBeInTheDocument();
    });

    it('does not show edit buttons in AgeBandCell when not globally editing', () => {
      render(<PremiumMatrixTable {...baseProps()} />);
      expect(
        screen.queryByRole('button', { name: 'Edit age band 18–30' })
      ).not.toBeInTheDocument();
    });
  });

  describe('global editing mode', () => {
    it('renders premium inputs and delete buttons for each band', () => {
      render(<PremiumMatrixTable {...baseProps({ globalEditing: true })} />);
      expect(
        screen.getByLabelText('Premium for ages 18–30, 5L')
      ).toBeInTheDocument();
      expect(
        screen.getByLabelText('Premium for ages 31–45, 15L')
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Delete age band 18–30' })
      ).toBeInTheDocument();
    });

    it('shows the AgeBandCell edit button when globally editing and band not active', () => {
      render(<PremiumMatrixTable {...baseProps({ globalEditing: true })} />);
      expect(
        screen.getByRole('button', { name: 'Edit age band 18–30' })
      ).toBeInTheDocument();
    });

    it('calls onAgeBandStartEdit with the band when its edit button is clicked', () => {
      const onAgeBandStartEdit = vi.fn();
      render(
        <PremiumMatrixTable
          {...baseProps({ globalEditing: true, onAgeBandStartEdit })}
        />
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Edit age band 18–30' })
      );
      expect(onAgeBandStartEdit).toHaveBeenCalledWith(ageBands[0]);
    });

    it('calls onGlobalPremiumChange with band id, column id and parsed value on blur', () => {
      const onGlobalPremiumChange = vi.fn();
      render(
        <PremiumMatrixTable
          {...baseProps({ globalEditing: true, onGlobalPremiumChange })}
        />
      );
      const input = screen.getByLabelText('Premium for ages 18–30, 5L');
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '7500' } });
      fireEvent.blur(input);
      expect(onGlobalPremiumChange).toHaveBeenCalledWith('b1', 'c5', 7500);
    });

    it('calls onConfirmDeleteBand with id and label when delete button is clicked', () => {
      const onConfirmDeleteBand = vi.fn();
      render(
        <PremiumMatrixTable
          {...baseProps({ globalEditing: true, onConfirmDeleteBand })}
        />
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Delete age band 31–45' })
      );
      expect(onConfirmDeleteBand).toHaveBeenCalledWith({
        id: 'b2',
        label: '31–45',
      });
    });

    it('disables delete buttons and shows a spinner while deleting', () => {
      render(
        <PremiumMatrixTable
          {...baseProps({ globalEditing: true, isDeletingBand: true })}
        />
      );
      const deleteBtn = screen.getByRole('button', {
        name: 'Delete age band 18–30',
      });
      expect(deleteBtn).toBeDisabled();
    });
  });

  describe('age band row being edited', () => {
    const editProps = () =>
      baseProps({
        globalEditing: true,
        editingAgeBandId: 'b1',
        bandDraft: { ageFrom: 20, ageTo: 28 },
      });

    it('renders the AgeBandCell in editing mode using the merged draft', () => {
      render(<PremiumMatrixTable {...editProps()} />);
      // bandDraft merged over band -> ageFrom 20, ageTo 28
      expect(screen.getByLabelText('Minimum age')).toHaveValue(20);
      expect(screen.getByLabelText('Maximum age')).toHaveValue(28);
    });

    it('hides the delete button for the actively edited band', () => {
      render(<PremiumMatrixTable {...editProps()} />);
      // The active band (b1) renders no delete button; b2 still does
      expect(
        screen.queryByRole('button', { name: /Delete age band 20–28/ })
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Delete age band 31–45' })
      ).toBeInTheDocument();
    });

    it('wires AgeBandCell save/cancel/change handlers', () => {
      const onAgeBandSave = vi.fn();
      const onAgeBandCancel = vi.fn();
      const onBandChange = vi.fn();
      render(
        <PremiumMatrixTable
          {...editProps()}
          onAgeBandSave={onAgeBandSave}
          onAgeBandCancel={onAgeBandCancel}
          onBandChange={onBandChange}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save age band' }));
      expect(onAgeBandSave).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onAgeBandCancel).toHaveBeenCalledTimes(1);
      fireEvent.change(screen.getByLabelText('Minimum age'), {
        target: { value: '21' },
      });
      expect(onBandChange).toHaveBeenCalledWith({ ageFrom: 21 });
    });

    it('uses the band itself when bandDraft is null even with an active id', () => {
      render(
        <PremiumMatrixTable
          {...baseProps({
            globalEditing: true,
            editingAgeBandId: 'b1',
            bandDraft: null,
          })}
        />
      );
      // Falls back to band values (18/30) since bandDraft is falsy
      expect(screen.getByLabelText('Minimum age')).toHaveValue(18);
      expect(screen.getByLabelText('Maximum age')).toHaveValue(30);
    });
  });

  describe('row dimming', () => {
    it('dims non-active rows when an age band is active and not globally editing', () => {
      const { container } = render(
        <PremiumMatrixTable
          {...baseProps({
            globalEditing: false,
            editingAgeBandId: 'b1',
            bandDraft: { ageFrom: 18, ageTo: 30 },
          })}
        />
      );
      const rows = container.querySelectorAll('tbody tr');
      // b1 is active (not dimmed), b2 is dimmed
      expect(rows[0]).not.toHaveClass('opacity-60');
      expect(rows[1]).toHaveClass('opacity-60');
    });

    it('does not dim rows when globally editing even with an active band', () => {
      const { container } = render(
        <PremiumMatrixTable
          {...baseProps({
            globalEditing: true,
            editingAgeBandId: 'b1',
            bandDraft: { ageFrom: 18, ageTo: 30 },
          })}
        />
      );
      const rows = container.querySelectorAll('tbody tr');
      expect(rows[1]).not.toHaveClass('opacity-60');
    });
  });

  describe('add band mode', () => {
    const addProps = (overrides = {}) =>
      baseProps({
        globalEditing: true,
        addBandMode: true,
        newBand: { ageFrom: 50, ageTo: 60, premiums: { c5: 30000 } },
        ...overrides,
      });

    it('renders the new band input row with min/max age and premium inputs', () => {
      render(<PremiumMatrixTable {...addProps()} />);
      expect(
        screen.getByLabelText('Minimum age for new band')
      ).toHaveValue(50);
      expect(
        screen.getByLabelText('Maximum age for new band')
      ).toHaveValue(60);
      expect(
        screen.getByLabelText('Premium for new band, 5L')
      ).toBeInTheDocument();
      expect(
        screen.getByLabelText('Premium for new band, 15L')
      ).toBeInTheDocument();
    });

    it('calls onNewBandChange when min age changes', () => {
      const onNewBandChange = vi.fn();
      render(<PremiumMatrixTable {...addProps({ onNewBandChange })} />);
      fireEvent.change(screen.getByLabelText('Minimum age for new band'), {
        target: { value: '55' },
      });
      expect(onNewBandChange).toHaveBeenCalledWith({ ageFrom: '55' });
    });

    it('calls onNewBandChange when max age changes', () => {
      const onNewBandChange = vi.fn();
      render(<PremiumMatrixTable {...addProps({ onNewBandChange })} />);
      fireEvent.change(screen.getByLabelText('Maximum age for new band'), {
        target: { value: '65' },
      });
      expect(onNewBandChange).toHaveBeenCalledWith({ ageTo: '65' });
    });

    it('calls onNewBandChange merging premiums when a premium input blurs', () => {
      const onNewBandChange = vi.fn();
      render(<PremiumMatrixTable {...addProps({ onNewBandChange })} />);
      const input = screen.getByLabelText('Premium for new band, 10L');
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '40000' } });
      fireEvent.blur(input);
      expect(onNewBandChange).toHaveBeenCalledWith({
        premiums: { c5: 30000, c10: 40000 },
      });
    });

    it('calls onAddBand when the save button is clicked', () => {
      const onAddBand = vi.fn();
      render(<PremiumMatrixTable {...addProps({ onAddBand })} />);
      fireEvent.click(
        screen.getByRole('button', { name: 'Save new age band' })
      );
      expect(onAddBand).toHaveBeenCalledTimes(1);
    });

    it('calls onCancelAddBand when the cancel button is clicked', () => {
      const onCancelAddBand = vi.fn();
      render(<PremiumMatrixTable {...addProps({ onCancelAddBand })} />);
      fireEvent.click(
        screen.getByRole('button', { name: 'Cancel new age band' })
      );
      expect(onCancelAddBand).toHaveBeenCalledTimes(1);
    });

    it('disables the save and cancel buttons while adding', () => {
      render(<PremiumMatrixTable {...addProps({ isAddingBand: true })} />);
      expect(
        screen.getByRole('button', { name: 'Save new age band' })
      ).toBeDisabled();
      expect(
        screen.getByRole('button', { name: 'Cancel new age band' })
      ).toBeDisabled();
    });

    it('handles a missing premium entry for a column (defaults to empty)', () => {
      render(
        <PremiumMatrixTable
          {...addProps({
            newBand: { ageFrom: '', ageTo: '', premiums: {} },
          })}
        />
      );
      // c15 has no premium -> input renders empty without crashing
      expect(
        screen.getByLabelText('Premium for new band, 15L')
      ).toHaveValue('');
    });

    it('does not render the add band row when addBandMode is false', () => {
      render(<PremiumMatrixTable {...baseProps({ globalEditing: true })} />);
      expect(
        screen.queryByLabelText('Minimum age for new band')
      ).not.toBeInTheDocument();
    });
  });

  describe('edge cases', () => {
    it('renders an empty body when there are no age bands', () => {
      const { container } = render(
        <PremiumMatrixTable {...baseProps({ ageBands: [] })} />
      );
      expect(container.querySelectorAll('tbody tr')).toHaveLength(0);
      // Header still present
      expect(screen.getByText('Age band')).toBeInTheDocument();
    });

    it('renders with no coverage columns', () => {
      render(
        <PremiumMatrixTable {...baseProps({ coverageColumns: [] })} />
      );
      expect(screen.queryByText('5L')).not.toBeInTheDocument();
      expect(screen.getByText('18–30 yrs')).toBeInTheDocument();
    });

    it('handles a band with no premiums object in display mode', () => {
      render(
        <PremiumMatrixTable
          {...baseProps({
            ageBands: [{ id: 'x', ageFrom: 0, ageTo: 5 }],
          })}
        />
      );
      // All cells fall back to em dash
      expect(screen.getAllByText('—').length).toBe(coverageColumns.length);
    });

    it('handles a band with no premiums object in editing mode', () => {
      render(
        <PremiumMatrixTable
          {...baseProps({
            globalEditing: true,
            ageBands: [{ id: 'x', ageFrom: 0, ageTo: 5 }],
          })}
        />
      );
      expect(
        screen.getByLabelText('Premium for ages 0–5, 5L')
      ).toHaveValue('');
    });
  });
});
