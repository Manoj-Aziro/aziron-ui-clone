import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

import PremiumMatrixDialogs from '../PremiumMatrixDialogs';
import { DISCARD_CHANGES_DIALOG } from '../utils';

// ConfirmDialog uses react-i18next; provide a passthrough translator.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => opts?.defaultValue || key,
  }),
}));

function makeProps(overrides = {}) {
  return {
    confirmCancel: false,
    onConfirmCancel: vi.fn(),
    onDismissCancel: vi.fn(),
    confirmDeleteBand: null,
    onConfirmDeleteBand: vi.fn(),
    onDismissDeleteBand: vi.fn(),
    confirmDeleteColumn: null,
    onConfirmDeleteColumn: vi.fn(),
    onDismissDeleteColumn: vi.fn(),
    isDeletingColumn: false,
    importOpen: false,
    importText: '',
    importError: '',
    onImportTextChange: vi.fn(),
    onImportErrorClear: vi.fn(),
    onRunImport: vi.fn(),
    onCloseImport: vi.fn(),
    ...overrides,
  };
}

describe('PremiumMatrixDialogs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing visible when all dialogs are closed', () => {
    const props = makeProps();
    render(<PremiumMatrixDialogs {...props} />);

    // Discard / delete band / delete column dialogs are closed.
    expect(screen.queryByText(DISCARD_CHANGES_DIALOG.title)).not.toBeInTheDocument();
    expect(screen.queryByText('Delete age band?')).not.toBeInTheDocument();
    expect(screen.queryByText('Remove coverage column?')).not.toBeInTheDocument();
    // Import dialog is closed.
    expect(screen.queryByText('Import premium matrix')).not.toBeInTheDocument();
  });

  it('shows the discard-changes confirm dialog and wires confirm/dismiss', () => {
    const props = makeProps({ confirmCancel: true });
    render(<PremiumMatrixDialogs {...props} />);

    expect(screen.getByText(DISCARD_CHANGES_DIALOG.title)).toBeInTheDocument();
    expect(screen.getByText(DISCARD_CHANGES_DIALOG.description)).toBeInTheDocument();

    // Confirm button uses DISCARD_CHANGES_DIALOG.confirmText.
    fireEvent.click(screen.getByRole('button', { name: DISCARD_CHANGES_DIALOG.confirmText }));
    expect(props.onConfirmCancel).toHaveBeenCalledTimes(1);

    // Cancel button uses DISCARD_CHANGES_DIALOG.cancelText -> onClose (onDismissCancel).
    fireEvent.click(screen.getByRole('button', { name: DISCARD_CHANGES_DIALOG.cancelText }));
    expect(props.onDismissCancel).toHaveBeenCalled();
  });

  it('renders delete-band dialog with the band label and confirms with the band id', () => {
    const props = makeProps({
      confirmDeleteBand: { id: 'band-7', label: '36-45' },
    });
    render(<PremiumMatrixDialogs {...props} />);

    expect(screen.getByText('Delete age band?')).toBeInTheDocument();
    expect(
      screen.getByText(/Remove the age band 36-45\? Employees in that range/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(props.onConfirmDeleteBand).toHaveBeenCalledWith('band-7');
  });

  it('confirms delete-band with undefined id when band object has no id (optional chaining branch)', () => {
    const props = makeProps({
      confirmDeleteBand: { label: '0-35' }, // no id
    });
    render(<PremiumMatrixDialogs {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(props.onConfirmDeleteBand).toHaveBeenCalledWith(undefined);
  });

  it('renders delete-column dialog with the column label and confirms with the column id', () => {
    const props = makeProps({
      confirmDeleteColumn: { id: 'col-3', label: '5L' },
    });
    render(<PremiumMatrixDialogs {...props} />);

    expect(screen.getByText('Remove coverage column?')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Remove 5L coverage from the matrix\? Premiums in that column will be deleted\./
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(props.onConfirmDeleteColumn).toHaveBeenCalledWith('col-3');
  });

  it('disables the column-delete confirm button while deleting (loading branch)', () => {
    const props = makeProps({
      confirmDeleteColumn: { id: 'col-1', label: '1L' },
      isDeletingColumn: true,
    });
    render(<PremiumMatrixDialogs {...props} />);

    // While loading, ConfirmDialog shows the processing label instead of "Remove".
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    const processingBtn = screen.getByRole('button', { name: 'status.processing' });
    expect(processingBtn).toBeDisabled();
  });

  it('opens the import dialog and renders header, textarea and helper text', () => {
    const props = makeProps({ importOpen: true, importText: 'seeded text' });
    render(<PremiumMatrixDialogs {...props} />);

    expect(screen.getByText('Import premium matrix')).toBeInTheDocument();
    const textarea = screen.getByLabelText('Premium matrix CSV');
    expect(textarea).toHaveValue('seeded text');
    expect(screen.getByText(/Paste CSV or tab-separated values/)).toBeInTheDocument();
  });

  it('does not render the import error alert when there is no error', () => {
    const props = makeProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders the import error alert when importError is set', () => {
    const props = makeProps({ importOpen: true, importError: 'Bad header row.' });
    render(<PremiumMatrixDialogs {...props} />);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Bad header row.')).toBeInTheDocument();
  });

  it('calls onImportTextChange and onImportErrorClear on textarea change', () => {
    const props = makeProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);

    fireEvent.change(screen.getByLabelText('Premium matrix CSV'), {
      target: { value: '0-35,4852' },
    });
    expect(props.onImportTextChange).toHaveBeenCalledWith('0-35,4852');
    expect(props.onImportErrorClear).toHaveBeenCalledTimes(1);
  });

  it('wires the import footer Cancel and Import matrix buttons', () => {
    const props = makeProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onCloseImport).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Import matrix' }));
    expect(props.onRunImport).toHaveBeenCalledTimes(1);
  });

  it('invokes onCloseImport when the import dialog requests to close (onOpenChange false)', () => {
    const props = makeProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);

    // Radix closes the dialog on Escape, triggering onOpenChange(false).
    fireEvent.keyDown(document.activeElement || document.body, {
      key: 'Escape',
      code: 'Escape',
    });
    expect(props.onCloseImport).toHaveBeenCalled();
  });
});
