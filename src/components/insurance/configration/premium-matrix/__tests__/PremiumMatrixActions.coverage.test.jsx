import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PremiumMatrixActions from '../PremiumMatrixActions';

vi.mock('lucide-react', () => ({
  Upload: (props) => <span data-testid="icon-upload" {...props} />,
  Plus: (props) => <span data-testid="icon-plus" {...props} />,
  Save: (props) => <span data-testid="icon-save" {...props} />,
  X: (props) => <span data-testid="icon-x" {...props} />,
}));

describe('PremiumMatrixActions', () => {
  it('renders only the Edit button when not editing', () => {
    const onEdit = vi.fn();
    render(<PremiumMatrixActions editing={false} onEdit={onEdit} />);

    const editBtn = screen.getByRole('button', { name: 'Edit' });
    expect(editBtn).toBeInTheDocument();

    // Editing-mode buttons should not be present
    expect(screen.queryByRole('button', { name: /Import spreadsheet/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add age band/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Save/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancel/i })).toBeNull();
  });

  it('invokes onEdit when Edit is clicked', () => {
    const onEdit = vi.fn();
    render(<PremiumMatrixActions editing={false} onEdit={onEdit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('renders the editing toolbar (Import/Add/Save/Cancel) when editing', () => {
    render(
      <PremiumMatrixActions
        editing
        onImport={vi.fn()}
        onAddBand={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        saveDisabled={false}
        addBandMode={false}
      />,
    );

    expect(screen.getByRole('button', { name: /Import spreadsheet/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add age band/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();

    // Edit button is hidden in editing mode
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();

    // Icons rendered
    expect(screen.getByTestId('icon-upload')).toBeInTheDocument();
    expect(screen.getByTestId('icon-plus')).toBeInTheDocument();
    expect(screen.getByTestId('icon-save')).toBeInTheDocument();
    expect(screen.getByTestId('icon-x')).toBeInTheDocument();
  });

  it('invokes the corresponding handlers in editing mode', () => {
    const onImport = vi.fn();
    const onAddBand = vi.fn();
    const onSave = vi.fn();
    const onCancel = vi.fn();

    render(
      <PremiumMatrixActions
        editing
        onImport={onImport}
        onAddBand={onAddBand}
        onSave={onSave}
        onCancel={onCancel}
        saveDisabled={false}
        addBandMode={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Import spreadsheet/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add age band/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save/i }));
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onAddBand).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('disables Add age band when addBandMode is true', () => {
    render(
      <PremiumMatrixActions
        editing
        onImport={vi.fn()}
        onAddBand={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        saveDisabled={false}
        addBandMode
      />,
    );

    expect(screen.getByRole('button', { name: /Add age band/i })).toBeDisabled();
  });

  it('disables Save when saveDisabled is true', () => {
    render(
      <PremiumMatrixActions
        editing
        onImport={vi.fn()}
        onAddBand={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        saveDisabled
        addBandMode={false}
      />,
    );

    expect(screen.getByRole('button', { name: /Save/i })).toBeDisabled();
  });

  it('keeps Add age band and Save enabled when their flags are false', () => {
    render(
      <PremiumMatrixActions
        editing
        onImport={vi.fn()}
        onAddBand={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        saveDisabled={false}
        addBandMode={false}
      />,
    );

    expect(screen.getByRole('button', { name: /Add age band/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Save/i })).toBeEnabled();
  });
});
