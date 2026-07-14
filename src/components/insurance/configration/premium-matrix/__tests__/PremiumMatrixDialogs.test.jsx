import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  AlertCircle: () => <span data-testid="alert-icon" />,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, onOpenChange, children }) =>
    open ? (
      <div data-testid="import-dialog">
        <button onClick={() => onOpenChange(false)}>dialog-close</button>
        <button onClick={() => onOpenChange(true)}>dialog-open</button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
}));

const confirmMocks = vi.hoisted(() => ({ instances: [] }));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: (props) => {
    confirmMocks.instances.push(props);
    return props.open ? (
      <div data-testid="confirm-dialog">
        <span>{props.title}</span>
        <span>{props.description}</span>
        <button onClick={props.onConfirm}>{props.confirmText ?? 'confirm'}</button>
        <button onClick={props.onClose}>close</button>
      </div>
    ) : null;
  },
}));

vi.mock('../utils', () => ({
  DISCARD_CHANGES_DIALOG: { title: 'Discard changes?', confirmText: 'Discard' },
}));

import PremiumMatrixDialogs from '../PremiumMatrixDialogs';

function baseProps(overrides = {}) {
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
  it('renders the discard-changes confirm dialog when confirmCancel is set', () => {
    const props = baseProps({ confirmCancel: true });
    render(<PremiumMatrixDialogs {...props} />);
    expect(screen.getByText('Discard changes?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Discard'));
    expect(props.onConfirmCancel).toHaveBeenCalled();
  });

  it('renders the delete-band dialog with the band label and confirms with id', () => {
    const props = baseProps({ confirmDeleteBand: { id: 7, label: '18–25' } });
    render(<PremiumMatrixDialogs {...props} />);
    expect(screen.getByText('Delete age band?')).toBeInTheDocument();
    expect(screen.getByText(/18–25/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Delete'));
    expect(props.onConfirmDeleteBand).toHaveBeenCalledWith(7);
  });

  it('renders the delete-column dialog and confirms with id', () => {
    const props = baseProps({
      confirmDeleteColumn: { id: 'c2', label: '₹2L' },
      isDeletingColumn: true,
    });
    render(<PremiumMatrixDialogs {...props} />);
    expect(screen.getByText('Remove coverage column?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Remove'));
    expect(props.onConfirmDeleteColumn).toHaveBeenCalledWith('c2');
  });

  it('renders empty descriptions when delete targets are null', () => {
    render(<PremiumMatrixDialogs {...baseProps()} />);
    // None of the confirm dialogs render their open content
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
  });

  it('renders the import dialog, types text and clears the error', () => {
    const props = baseProps({ importOpen: true, importError: 'Bad CSV' });
    render(<PremiumMatrixDialogs {...props} />);
    expect(screen.getByText('Import premium matrix')).toBeInTheDocument();
    expect(screen.getByText('Bad CSV')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Premium matrix CSV'), {
      target: { value: '0-35,4852' },
    });
    expect(props.onImportTextChange).toHaveBeenCalledWith('0-35,4852');
    expect(props.onImportErrorClear).toHaveBeenCalled();
  });

  it('runs and cancels import via the footer buttons', () => {
    const props = baseProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);
    fireEvent.click(screen.getByText('Import matrix'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(props.onRunImport).toHaveBeenCalled();
    expect(props.onCloseImport).toHaveBeenCalled();
  });

  it('closes the import dialog through onOpenChange(false)', () => {
    const props = baseProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);
    fireEvent.click(screen.getByText('dialog-close'));
    expect(props.onCloseImport).toHaveBeenCalled();
  });

  it('ignores onOpenChange(true) without closing the import dialog', () => {
    const props = baseProps({ importOpen: true });
    render(<PremiumMatrixDialogs {...props} />);
    fireEvent.click(screen.getByText('dialog-open'));
    expect(props.onCloseImport).not.toHaveBeenCalled();
  });
});
